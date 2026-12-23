export type UserRole = 'admin' | 'employee';

export type FileKind = 'photo' | 'video' | 'pdf' | 'other';

export interface UserProfile {
  id: string;
  login_id: string;
  display_name: string;
  role: UserRole;
  active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface AttachmentDownloadReceipt {
  attachment_id: string;
  admin_id: string;
  admin_login_id: string;
  admin_name: string;
  downloaded_at: string;
}

export interface AttachmentItem {
  id: string;
  message_id: string;
  file_name: string;
  mime_type: string;
  file_kind: FileKind;
  size_bytes: number;
  storage_path: string;
  cloud_purged: boolean;
  cloud_purged_at?: string | null;
  cloud_purged_by?: string | null;
  cloud_purged_by_name?: string | null;
  created_at: string;
  downloads: AttachmentDownloadReceipt[];
  /** Client-only flag: true when this admin device has a local copy saved */
  saved_locally?: boolean;
}

export interface ChatMessage {
  id: string;
  sender_id: string;
  sender_login_id: string;
  sender_name: string;
  sender_role: UserRole;
  body: string;
  reply_to_id?: string | null;
  reply_preview?: string | null;
  reply_sender_name?: string | null;
  created_at: string;
  attachments: AttachmentItem[];
  /** Client-only delivery status for active employee/admin sends */
  delivery_status?: 'queued' | 'uploading' | 'sent' | 'failed';
}

export interface QueuedFileItem {
  id: string;
  name: string;
  mime_type: string;
  file_kind: FileKind;
  size_bytes: number;
  blob: Blob;
}

export interface QueuedMessage {
  id: string;
  owner_id: string;
  owner_login_id: string;
  owner_name: string;
  owner_role: UserRole;
  body: string;
  reply_to_id?: string | null;
  reply_preview?: string | null;
  reply_sender_name?: string | null;
  files: QueuedFileItem[];
  created_at: string;
  status: 'queued' | 'uploading' | 'failed';
  progress: number;
  error?: string;
  retries: number;
}

export interface AuthSessionState {
  user: UserProfile;
  /** Only used for employees: messages created >= this ISO time are visible until explicit Logout */
  sessionStartedAt: string | null;
  mode: 'live' | 'demo';
}

export interface AppLockConfig {
  enabled: boolean;
  pinHash: string;
  salt: string;
  biometricEnabled: boolean;
  lockOnVaultOpen: boolean;
}

export type AppTab = 'chat' | 'vault' | 'team' | 'settings';
