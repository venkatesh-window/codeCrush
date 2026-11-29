import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Difficulty as PrismaDifficulty,
  ImportBatchStatus as PrismaImportBatchStatus,
  ImportSourceFormat as PrismaImportSourceFormat,
  Platform as PrismaPlatform,
  type Prisma,
} from '@prisma/client';
import {
  CreateProblemSchema,
  Difficulty,
  ImportBatchStatus,
  ImportProblemsCommitSchema,
  ImportProblemsValidateSchema,
  ImportRowStatus,
  ImportSourceFormat,
  Platform,
  formatCsvRow,
  normalizeExternalProblemKey,
  normalizeTopicName,
  type ImportCommitResult,
  type ImportErrorReportEntry,
  type ImportProblemsCommitInput,
  type ImportProblemsValidateInput,
  type ImportRowPreview,
  type ImportValidationSummary,
  type NormalizedImportProblemPayload,
} from '@codecrush/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProblemsRepository } from '../problems/problems.repository';
import { parseCsvRecords } from './csv-parser';

const MAX_IMPORT_ROWS = 5000;

function readStringField(raw: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    const value = raw[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value.trim();
    }
    if (typeof value === 'number') {
      return String(value);
    }
  }
  return '';
}

function parseTopicsField(raw: Record<string, unknown>): string[] {
  const value = raw.topics ?? raw.topicTags ?? raw.tags ?? raw.topic;
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? normalizeTopicName(item) : ''))
      .filter((item) => item.length > 0);
  }
  if (typeof value === 'string') {
    return value
      .split(/[|;,]/)
      .map((item) => normalizeTopicName(item))
      .filter((item) => item.length > 0);
  }
  return [];
}

function parseOptionalRating(raw: Record<string, unknown>): {
  value: number | null;
  error?: string;
} {
  const candidate = raw.platformRating ?? raw.platform_rating ?? raw.rating;
  if (candidate === undefined || candidate === null || candidate === '') {
    return { value: null };
  }
  if (typeof candidate === 'number') {
    if (!Number.isInteger(candidate)) {
      return { value: null, error: 'platformRating must be a whole integer' };
    }
    return { value: candidate };
  }
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (!trimmed) return { value: null };
    const parsed = Number(trimmed);
    if (!Number.isInteger(parsed)) {
      return { value: null, error: 'platformRating must be a whole integer' };
    }
    return { value: parsed };
  }
  return { value: null, error: 'platformRating must be numeric' };
}

function normalizePlatformString(rawValue: string): string {
  const upper = rawValue.trim().toUpperCase();
  if (upper === 'LC') return Platform.LEETCODE;
  if (upper === 'CF') return Platform.CODEFORCES;
  return upper;
}

@Injectable()
export class ImportsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ProblemsRepository) private readonly problemsRepository: ProblemsRepository,
    @Inject(AuditService) private readonly auditService: AuditService,
  ) {}

  private parseSourceRecords(
    format: ImportSourceFormat,
    content: string,
  ): Array<Record<string, unknown>> {
    let records: Array<Record<string, unknown>>;
    if (format === ImportSourceFormat.CSV) {
      records = parseCsvRecords(content);
    } else {
      let parsed: unknown;
      try {
        parsed = JSON.parse(content);
      } catch {
        throw new BadRequestException(
          'Invalid JSON payload. Expected a JSON array of problem objects.',
        );
      }

      const list = Array.isArray(parsed)
        ? parsed
        : parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { problems?: unknown }).problems)
          ? (parsed as { problems: unknown[] }).problems
          : null;

      if (!list) {
        throw new BadRequestException(
          'JSON import must be an array of objects or { "problems": [...] }.',
        );
      }
      if (list.length === 0) {
        throw new BadRequestException('JSON import array contains zero problems.');
      }
      if (!list.every((item) => item && typeof item === 'object' && !Array.isArray(item))) {
        throw new BadRequestException('Every JSON import entry must be an object.');
      }
      records = list as Array<Record<string, unknown>>;
    }

    if (records.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`Import exceeds maximum ${MAX_IMPORT_ROWS} rows per batch.`);
    }

    return records;
  }

  async validateImport(
    actorId: string,
    rawInput: ImportProblemsValidateInput,
  ): Promise<ImportValidationSummary> {
    const parsedInput = ImportProblemsValidateSchema.safeParse(rawInput);
    if (!parsedInput.success) {
      throw new BadRequestException(parsedInput.error.issues.map((i) => i.message));
    }

    const input = parsedInput.data;
    const records = this.parseSourceRecords(input.format, input.content);

    const existingRows = await this.prisma.problem.findMany({
      select: { platform: true, externalProblemKey: true },
    });
    const existingKeys = new Set(
      existingRows.map((row) => `${row.platform}:${row.externalProblemKey}`),
    );
    const seenInFile = new Set<string>();

    const previewRows: ImportRowPreview[] = [];
    const errorReport: ImportErrorReportEntry[] = [];
    let validRows = 0;
    let invalidRows = 0;
    let duplicateRows = 0;
    let warningCount = 0;

    for (let idx = 0; idx < records.length; idx += 1) {
      const rowNumber = idx + 1;
      const raw = records[idx]!;
      const errors: string[] = [];
      const warnings: string[] = [];

      const platformRaw = normalizePlatformString(readStringField(raw, ['platform']));
      const titleRaw = readStringField(raw, ['title']);
      const keyRaw = readStringField(raw, [
        'externalProblemKey',
        'external_problem_key',
        'externalProblemId',
        'key',
        'slug',
      ]);
      const urlRaw = readStringField(raw, ['problemUrl', 'problem_url', 'externalUrl', 'url']);
      const difficultyRaw = readStringField(raw, ['difficulty']).toUpperCase();
      const descriptionRaw = readStringField(raw, ['description', 'adminNote', 'note']);
      const topics = parseTopicsField(raw);
      const ratingParsed = parseOptionalRating(raw);

      if (ratingParsed.error) {
        errors.push(ratingParsed.error);
      }

      const candidate = {
        platform: platformRaw,
        title: titleRaw,
        externalProblemKey: keyRaw,
        problemUrl: urlRaw,
        difficulty: difficultyRaw,
        topics,
        platformRating: ratingParsed.value,
        description: descriptionRaw || null,
      };

      const validation = CreateProblemSchema.safeParse(candidate);
      if (!validation.success) {
        for (const issue of validation.error.issues) {
          const pathPrefix = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
          errors.push(`${pathPrefix}${issue.message}`);
        }
      }

      if (errors.length > 0 || !validation.success) {
        invalidRows += 1;
        previewRows.push({
          rowNumber,
          status: ImportRowStatus.INVALID,
          raw,
          errors,
          warnings,
        });
        errorReport.push({
          rowNumber,
          status: ImportRowStatus.INVALID,
          platform: platformRaw || undefined,
          externalProblemKey: keyRaw || undefined,
          title: titleRaw || undefined,
          errors,
          warnings,
        });
        continue;
      }

      const normalized: NormalizedImportProblemPayload = {
        platform: validation.data.platform,
        title: validation.data.title,
        externalProblemKey: validation.data.externalProblemKey,
        problemUrl: validation.data.problemUrl,
        difficulty: validation.data.difficulty as Difficulty,
        topics: validation.data.topics,
        platformRating: validation.data.platformRating,
        description: validation.data.description,
      };

      const compositeKey = `${normalized.platform}:${normalizeExternalProblemKey(normalized.platform, normalized.externalProblemKey)}`;

      if (normalized.topics.length === 0) {
        warnings.push('No topics provided; consider assigning normalized topics.');
      }
      if (normalized.platform === Platform.CODEFORCES && normalized.platformRating === null) {
        warnings.push('Codeforces rating omitted; internal difficulty will be used alone.');
      }

      if (seenInFile.has(compositeKey)) {
        duplicateRows += 1;
        const dupMsg = `Duplicate in uploaded file for ${normalized.platform} "${normalized.externalProblemKey}".`;
        previewRows.push({
          rowNumber,
          status: ImportRowStatus.DUPLICATE_IN_FILE,
          raw,
          normalized,
          errors: [dupMsg],
          warnings,
        });
        errorReport.push({
          rowNumber,
          status: ImportRowStatus.DUPLICATE_IN_FILE,
          platform: normalized.platform,
          externalProblemKey: normalized.externalProblemKey,
          title: normalized.title,
          errors: [dupMsg],
          warnings,
        });
        continue;
      }

      seenInFile.add(compositeKey);

      if (existingKeys.has(compositeKey)) {
        duplicateRows += 1;
        const existsMsg = `Already exists in catalog (${normalized.platform} "${normalized.externalProblemKey}"); existing record will be preserved.`;
        previewRows.push({
          rowNumber,
          status: ImportRowStatus.DUPLICATE_EXISTING,
          raw,
          normalized,
          errors: [existsMsg],
          warnings,
        });
        errorReport.push({
          rowNumber,
          status: ImportRowStatus.DUPLICATE_EXISTING,
          platform: normalized.platform,
          externalProblemKey: normalized.externalProblemKey,
          title: normalized.title,
          errors: [existsMsg],
          warnings,
        });
        continue;
      }

      validRows += 1;
      warningCount += warnings.length;
      previewRows.push({
        rowNumber,
        status: ImportRowStatus.VALID,
        raw,
        normalized,
        errors: [],
        warnings,
      });
    }

    const batch = await this.prisma.$transaction(async (tx) => {
      const created = await tx.problemImportBatch.create({
        data: {
          uploadedById: actorId,
          fileName: input.fileName,
          format: input.format as PrismaImportSourceFormat,
          status: PrismaImportBatchStatus.VALIDATED,
          totalRows: records.length,
          validRows,
          invalidRows,
          duplicateRows,
          warningCount,
          previewJson: previewRows as unknown as Prisma.InputJsonValue,
          errorReportJson: errorReport as unknown as Prisma.InputJsonValue,
        },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'PROBLEM_IMPORT_VALIDATED',
          entityType: 'IMPORT_BATCH',
          entityId: created.id,
          summary: `Validated ${input.format} import "${input.fileName}": ${validRows} valid, ${invalidRows} invalid, ${duplicateRows} duplicates`,
        },
        tx,
      );

      return created;
    });

    return {
      batchId: batch.id,
      fileName: batch.fileName,
      format: batch.format as ImportSourceFormat,
      status: batch.status as ImportBatchStatus,
      totalRows: batch.totalRows,
      validRows: batch.validRows,
      invalidRows: batch.invalidRows,
      duplicateRows: batch.duplicateRows,
      warningCount: batch.warningCount,
      previewRows,
      errors: errorReport,
      createdAt: batch.createdAt.toISOString(),
    };
  }

  async commitImport(
    actorId: string,
    rawInput: ImportProblemsCommitInput,
  ): Promise<ImportCommitResult> {
    const parsed = ImportProblemsCommitSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues.map((i) => i.message));
    }

    const { batchId, dryRun } = parsed.data;
    const batch = await this.prisma.problemImportBatch.findUnique({ where: { id: batchId } });
    if (!batch) {
      throw new NotFoundException('Import batch not found');
    }

    if (!dryRun && batch.status === PrismaImportBatchStatus.COMMITTED) {
      throw new ConflictException('Import batch has already been committed.');
    }

    const previewRows = (batch.previewJson as unknown as ImportRowPreview[]) ?? [];
    const validCandidates = previewRows.filter(
      (row): row is ImportRowPreview & { normalized: NormalizedImportProblemPayload } =>
        row.status === ImportRowStatus.VALID && Boolean(row.normalized),
    );

    if (dryRun) {
      return {
        batchId: batch.id,
        status: batch.status as ImportBatchStatus,
        dryRun: true,
        importedCount: validCandidates.length,
        skippedCount: batch.invalidRows + batch.duplicateRows,
        invalidRows: batch.invalidRows,
        duplicateRows: batch.duplicateRows,
        committedAt: null,
      };
    }

    const committedAt = new Date();
    const result = await this.prisma.$transaction(async (tx) => {
      const existingRows = await tx.problem.findMany({
        select: { platform: true, externalProblemKey: true },
      });
      const existingKeys = new Set(
        existingRows.map((row) => `${row.platform}:${row.externalProblemKey}`),
      );

      let importedCount = 0;
      let raceDuplicates = 0;

      for (const row of validCandidates) {
        const candidate = row.normalized;
        const composite = `${candidate.platform}:${candidate.externalProblemKey}`;
        if (existingKeys.has(composite)) {
          raceDuplicates += 1;
          continue;
        }
        existingKeys.add(composite);

        const topicIds = await this.problemsRepository.resolveTopicIds(tx, candidate.topics);

        await tx.problem.create({
          data: {
            platform: candidate.platform as PrismaPlatform,
            title: candidate.title,
            externalProblemKey: candidate.externalProblemKey,
            problemUrl: candidate.problemUrl,
            difficulty: candidate.difficulty as PrismaDifficulty,
            platformRating: candidate.platformRating,
            description: candidate.description,
            isActive: true,
            topics:
              topicIds.length > 0
                ? { create: topicIds.map((topicId) => ({ topicId })) }
                : undefined,
          },
        });
        importedCount += 1;
      }

      const skippedCount = batch.invalidRows + batch.duplicateRows + raceDuplicates;

      const updatedBatch = await tx.problemImportBatch.update({
        where: { id: batch.id },
        data: {
          status: PrismaImportBatchStatus.COMMITTED,
          importedCount,
          skippedCount,
          committedAt,
        },
      });

      await this.auditService.record(
        {
          actorId,
          action: 'PROBLEM_IMPORT_COMMITTED',
          entityType: 'IMPORT_BATCH',
          entityId: batch.id,
          summary: `Committed bulk import "${batch.fileName}": ${importedCount} created, ${skippedCount} skipped`,
        },
        tx,
      );

      return updatedBatch;
    });

    return {
      batchId: result.id,
      status: result.status as ImportBatchStatus,
      dryRun: false,
      importedCount: result.importedCount,
      skippedCount: result.skippedCount,
      invalidRows: result.invalidRows,
      duplicateRows: result.duplicateRows,
      committedAt: result.committedAt ? result.committedAt.toISOString() : null,
    };
  }

  async getBatchErrorReport(
    batchId: string,
    format: 'json' | 'csv' = 'json',
  ): Promise<
    | { format: 'json'; batchId: string; fileName: string; errors: ImportErrorReportEntry[] }
    | { format: 'csv'; fileName: string; csv: string }
  > {
    const batch = await this.prisma.problemImportBatch.findUnique({ where: { id: batchId } });
    if (!batch) {
      throw new NotFoundException('Import batch not found');
    }

    const errors = (batch.errorReportJson as unknown as ImportErrorReportEntry[]) ?? [];
    if (format === 'csv') {
      const header = formatCsvRow([
        'rowNumber',
        'status',
        'platform',
        'externalProblemKey',
        'title',
        'errors',
        'warnings',
      ]);
      const lines = errors.map((entry) =>
        formatCsvRow([
          entry.rowNumber,
          entry.status,
          entry.platform ?? '',
          entry.externalProblemKey ?? '',
          entry.title ?? '',
          entry.errors.join(' | '),
          entry.warnings.join(' | '),
        ]),
      );
      return {
        format: 'csv',
        fileName: `${batch.fileName.replace(/\.[^.]+$/, '')}-error-report.csv`,
        csv: [header, ...lines].join('\r\n'),
      };
    }

    return {
      format: 'json',
      batchId: batch.id,
      fileName: batch.fileName,
      errors,
    };
  }
}
