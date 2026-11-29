import { AlertTriangle, CheckCircle2, Clock, Link2Off } from 'lucide-react';
import { PlatformConnectionStatus } from '@codecrush/shared';
import { Badge } from '@codecrush/ui';

export function formatConnectionLabel(status: PlatformConnectionStatus): string {
  switch (status) {
    case PlatformConnectionStatus.VERIFIED:
      return 'Verified';
    case PlatformConnectionStatus.LINKED_UNVERIFIED:
      return 'Linked, Verification Pending';
    case PlatformConnectionStatus.NEEDS_RECONNECT:
      return 'Needs Reconnection';
    case PlatformConnectionStatus.DISCONNECTED:
      return 'Disconnected';
    case PlatformConnectionStatus.NOT_CONNECTED:
    default:
      return 'Not Connected';
  }
}

export function PlatformConnectionBadge({ status }: { status: PlatformConnectionStatus }) {
  if (status === PlatformConnectionStatus.VERIFIED) {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        <span>Verified</span>
      </Badge>
    );
  }

  if (status === PlatformConnectionStatus.LINKED_UNVERIFIED) {
    return (
      <Badge variant="warning">
        <Clock className="h-3 w-3" aria-hidden="true" />
        <span>Linked, Verification Pending</span>
      </Badge>
    );
  }

  if (status === PlatformConnectionStatus.NEEDS_RECONNECT) {
    return (
      <Badge variant="destructive">
        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
        <span>Needs Reconnection</span>
      </Badge>
    );
  }

  if (status === PlatformConnectionStatus.DISCONNECTED) {
    return (
      <Badge variant="neutral">
        <Link2Off className="h-3 w-3" aria-hidden="true" />
        <span>Disconnected</span>
      </Badge>
    );
  }

  return <Badge variant="neutral">Not Connected</Badge>;
}
