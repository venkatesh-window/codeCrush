import * as React from 'react';
import { Link } from 'react-router';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Save,
  Trash2,
  Upload,
  User as UserIcon,
} from 'lucide-react';
import { UpdateProfileSchema } from '@codecrush/shared';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  Skeleton,
  Textarea,
  cn,
} from '@codecrush/ui';
import { AVATAR_OPTIONS, AvatarEmblem } from '@/components/illustrations/AvatarEmblem';
import {
  useProfileQuery,
  useRemoveAvatarMutation,
  useUpdateProfileMutation,
  useUploadAvatarMutation,
} from '@/features/auth/hooks/useAuth';
import { ApiError } from '@/lib/apiClient';

const MAX_AVATAR_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);

export function EditProfilePage() {
  const profileQuery = useProfileQuery();
  const updateProfileMutation = useUpdateProfileMutation();
  const uploadAvatarMutation = useUploadAvatarMutation();
  const removeAvatarMutation = useRemoveAvatarMutation();

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const [displayName, setDisplayName] = React.useState('');
  const [username, setUsername] = React.useState('');
  const [bio, setBio] = React.useState('');
  const [avatar, setAvatar] = React.useState('compass-fox');
  const [initialized, setInitialized] = React.useState(false);

  const [fieldErrors, setFieldErrors] = React.useState<{
    displayName?: string;
    username?: string;
    bio?: string;
  }>({});
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (profileQuery.data && !initialized) {
      setDisplayName(profileQuery.data.displayName ?? profileQuery.data.username);
      setUsername(profileQuery.data.username);
      setBio(profileQuery.data.bio ?? '');
      setAvatar(profileQuery.data.avatar || 'compass-fox');
      setInitialized(true);
    }
  }, [profileQuery.data, initialized]);

  if (profileQuery.isLoading) {
    return (
      <div
        className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6"
        aria-label="Loading profile editor"
      >
        <Skeleton className="h-20 w-full rounded-[var(--radius-xl)]" />
        <Skeleton className="h-96 w-full rounded-[var(--radius-xl)]" />
      </div>
    );
  }

  const profile = profileQuery.data;
  if (!profile) {
    return null;
  }

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (updateProfileMutation.isPending) return;

    setStatusMessage(null);
    setErrorMessage(null);

    const parsed = UpdateProfileSchema.safeParse({
      displayName: displayName.trim(),
      username: username.trim(),
      bio: bio.trim() === '' ? null : bio.trim(),
      avatar,
    });

    if (!parsed.success) {
      const nextErrors: { displayName?: string; username?: string; bio?: string } = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as 'displayName' | 'username' | 'bio' | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    try {
      await updateProfileMutation.mutateAsync(parsed.data);
      setStatusMessage('Profile changes saved to PostgreSQL.');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not update profile right now.');
      }
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setStatusMessage(null);
    setErrorMessage(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setErrorMessage('Please choose a PNG, JPEG, or WebP image file.');
      return;
    }

    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      setErrorMessage('Avatar image must be 2 MB or smaller.');
      return;
    }

    try {
      await uploadAvatarMutation.mutateAsync(file);
      setStatusMessage('Profile avatar uploaded and saved.');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Avatar upload failed. Please try again.');
      }
    }
  };

  const handleRemoveUploadedAvatar = async () => {
    setStatusMessage(null);
    setErrorMessage(null);
    try {
      await removeAvatarMutation.mutateAsync();
      setStatusMessage('Reverted to preset explorer emblem.');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Could not remove uploaded avatar.');
      }
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Edit Profile
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Customize your public adventurer identity, bio, and avatar.
          </p>
        </div>
        <Link to="/profile">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Profile</span>
          </Button>
        </Link>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-emerald-500/40 bg-[var(--status-success-bg)] px-4 py-3 text-sm font-semibold text-[var(--text-primary)]"
        >
          <CheckCircle2
            className="h-4 w-4 shrink-0 text-[var(--status-success)]"
            aria-hidden="true"
          />
          <span>{statusMessage}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-red-500/40 bg-[var(--action-destructive-tint)] px-4 py-3 text-sm font-semibold text-[var(--action-destructive)]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Avatar Studio</CardTitle>
          <CardDescription>
            Upload a custom image (PNG, JPEG, or WebP up to 2 MB) or select an explorer emblem.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <AvatarEmblem
                avatarId={avatar}
                avatarUrl={profile.avatarUrl}
                alt={`${profile.username} avatar preview`}
                size="lg"
              />
              <div>
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {profile.avatarUrl ? 'Custom Uploaded Avatar' : 'Preset Explorer Emblem'}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  Uploaded files are validated and served securely from the CodeCrush server.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="sr-only"
                aria-label="Upload avatar image"
                onChange={handleFileChange}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                isLoading={uploadAvatarMutation.isPending}
                loadingText="Uploading..."
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Upload Photo</span>
              </Button>

              {profile.avatarUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  isLoading={removeAvatarMutation.isPending}
                  onClick={handleRemoveUploadedAvatar}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  <span>Use Preset</span>
                </Button>
              ) : null}
            </div>
          </div>

          <div
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
            role="radiogroup"
            aria-label="Choose preset avatar emblem"
          >
            {AVATAR_OPTIONS.map((option) => {
              const selected = avatar === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setAvatar(option.id)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-[var(--radius-md)] border p-2.5 text-left transition-all cursor-pointer',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]',
                    selected
                      ? 'border-[var(--action-primary)] bg-[var(--action-primary-tint)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-elevated)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <AvatarEmblem avatarId={option.id} size="sm" />
                  <span className="text-xs font-bold text-[var(--text-primary)]">
                    {option.label}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserIcon className="h-5 w-5 text-[var(--action-primary)]" aria-hidden="true" />
            <span>Profile Identity</span>
          </CardTitle>
          <CardDescription>
            Usernames must remain unique across all CodeCrush accounts.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="edit-display-name" requiredMark>
                Display Name
              </Label>
              <Input
                id="edit-display-name"
                value={displayName}
                hasError={Boolean(fieldErrors.displayName)}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
                }}
              />
              {fieldErrors.displayName ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.displayName}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-username" requiredMark>
                Username
              </Label>
              <Input
                id="edit-username"
                value={username}
                hasError={Boolean(fieldErrors.username)}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, username: undefined }));
                }}
              />
              {fieldErrors.username ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.username}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="edit-bio">Bio</Label>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">
                  {bio.length}/280
                </span>
              </div>
              <Textarea
                id="edit-bio"
                placeholder="Share your favorite topics, contest goals, or languages..."
                value={bio}
                hasError={Boolean(fieldErrors.bio)}
                onChange={(e) => {
                  setBio(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, bio: undefined }));
                }}
              />
              {fieldErrors.bio ? (
                <p className="text-xs font-semibold text-[var(--action-destructive)]">
                  {fieldErrors.bio}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Link to="/profile">
                <Button type="button" variant="outline">
                  Cancel
                </Button>
              </Link>
              <Button
                type="submit"
                variant="primary"
                isLoading={updateProfileMutation.isPending}
                loadingText="Saving..."
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>Save Changes</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
