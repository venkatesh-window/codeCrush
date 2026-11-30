-- Add automatic public LeetCode GraphQL verification method without breaking existing enum values
ALTER TYPE "VerificationMethod" ADD VALUE IF NOT EXISTS 'LEETCODE_API';
