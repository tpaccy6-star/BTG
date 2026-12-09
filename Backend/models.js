import { DataTypes } from 'sequelize';
import sequelize from './database.js';

// --- User Model ---
export const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  email: {
    type: DataTypes.STRING,
    allowNull: false,
    unique: true
  },
  passwordHash: {
    type: DataTypes.STRING,
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('scholar', 'mentor', 'teacher', 'admin', 'collaborator', 'ceo'),
    allowNull: false
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  initials: {
    type: DataTypes.STRING,
    allowNull: false
  },
  university: {
    type: DataTypes.STRING,
    allowNull: true
  },
  yearLevel: {
    type: DataTypes.STRING,
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true
  },
  bio: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  streakDays: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  lastLoginDate: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  avatarUrl: {
    type: DataTypes.STRING,
    allowNull: true
  },
  cohortId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  assignedMentorId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  lastSeenAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  chatPrivacyJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '{"readReceipts":true,"lastSeen":true}'
  }
});

// --- Lesson Model ---
export const Lesson = sequelize.define('Lesson', {
  id: {
    type: DataTypes.STRING,
    primaryKey: true
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  pillar: {
    type: DataTypes.STRING,
    allowNull: false // 'career', 'entrepreneur', 'english', 'life'
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  videoUrl: {
    type: DataTypes.STRING,
    allowNull: true
  },
  resources: {
    type: DataTypes.TEXT, // JSON stringified resources
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT, // Rich text notes
    allowNull: true
  },
  quizData: {
    type: DataTypes.TEXT, // JSON stringified quiz questions
    allowNull: true
  },
  videoRestrictions: {
    type: DataTypes.TEXT, // JSON stringified restrictions
    allowNull: true,
    defaultValue: '{}'
  },
  duration: {
    type: DataTypes.INTEGER, // duration in minutes
    defaultValue: 30
  },
  cohortId: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  coverUrl: {
    type: DataTypes.STRING,
    allowNull: true
  }
});

// --- Submission Model ---
export const Submission = sequelize.define('Submission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  fileUrl: {
    type: DataTypes.STRING,
    allowNull: true
  },
  score: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  feedback: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('due', 'completed', 'graded'),
    defaultValue: 'due'
  },
  submittedAt: {
    type: DataTypes.DATE,
    allowNull: true
  }
});

// --- Message Model ---
export const Message = sequelize.define('Message', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  clientMessageId: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  senderId: {
    type: DataTypes.STRING,
    allowNull: false
  },
  senderName: {
    type: DataTypes.STRING,
    allowNull: false
  },
  recipientId: {
    type: DataTypes.STRING,
    allowNull: false // User UUID, 'cohort-<id>', 'group-all', or 'announcements-readonly'
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  messageType: {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'text' // 'text' | 'image' | 'document' | 'voice' | 'system'
  },
  replyToId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  replySnapshotJson: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  attachmentsJson: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  linkPreviewJson: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  reactionsJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '{}'
  },
  editedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  deletedForAll: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  deletedByModerator: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  moderatorReason: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  deletedForUserIdsJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '[]'
  },
  forwarded: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  starredByUserIdsJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '[]'
  },
  pinnedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  pinnedById: {
    type: DataTypes.UUID,
    allowNull: true
  },
  deliveredToJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '[]'
  },
  readByJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    defaultValue: '[]'
  },
  timestamp: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
});

// --- Chat Conversation Preferences (Pin, Mute, Archive, Unread, Clear, Block, Drafts, Sound) ---
export const ChatPreference = sequelize.define('ChatPreference', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'user_id'
  },
  conversationId: {
    type: DataTypes.STRING(120),
    allowNull: false,
    field: 'conversation_id'
  },
  isPinned: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_pinned'
  },
  pinnedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'pinned_at'
  },
  mutedUntil: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'muted_until'
  },
  isArchived: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_archived'
  },
  markedUnread: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'marked_unread'
  },
  clearedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'cleared_at'
  },
  isBlocked: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_blocked'
  },
  soundOverride: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'default', // 'default' | 'on' | 'off'
    field: 'sound_override'
  },
  draftText: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'draft_text'
  }
}, {
  tableName: 'chat_preferences',
  underscored: true,
  indexes: [{ unique: true, fields: ['user_id', 'conversation_id'] }]
});

// --- Chat Reports & Safeguarding Alerts ---
export const ChatReport = sequelize.define('ChatReport', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  messageId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'message_id'
  },
  conversationId: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'conversation_id'
  },
  reporterId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'reporter_id'
  },
  reportedUserId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'reported_user_id'
  },
  reason: {
    type: DataTypes.STRING(40),
    allowNull: false,
    defaultValue: 'other' // 'harassment' | 'inappropriate' | 'spam' | 'safeguarding' | 'other'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  messageExcerpt: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'message_excerpt'
  },
  status: {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'open' // 'open' | 'reviewed' | 'dismissed'
  },
  reviewedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'reviewed_by_id'
  }
}, {
  tableName: 'chat_reports',
  underscored: true
});

// --- Chat Audit Log (Edits, Deletions, Moderator Actions, Reports, Slow Mode) ---
export const ChatAuditLog = sequelize.define('ChatAuditLog', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  actorId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'actor_id'
  },
  actorName: {
    type: DataTypes.STRING(150),
    allowNull: true,
    field: 'actor_name'
  },
  actorRole: {
    type: DataTypes.STRING(40),
    allowNull: true,
    field: 'actor_role'
  },
  action: {
    type: DataTypes.STRING(40),
    allowNull: false
  },
  messageId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'message_id'
  },
  conversationId: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'conversation_id'
  },
  detailsJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'details_json'
  }
}, {
  tableName: 'chat_audit_logs',
  underscored: true
});

// --- Chat Channel Settings (Slow Mode & Read-Only Announcement Channels) ---
export const ChatChannelSetting = sequelize.define('ChatChannelSetting', {
  channelId: {
    type: DataTypes.STRING(120),
    primaryKey: true,
    field: 'channel_id'
  },
  slowModeSeconds: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'slow_mode_seconds'
  },
  readOnly: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'read_only'
  },
  updatedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'updated_by_id'
  }
}, {
  tableName: 'chat_channel_settings',
  underscored: true
});

// --- Attendance Model ---
export const Attendance = sequelize.define('Attendance', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('present', 'late', 'absent'),
    allowNull: false
  },
  verifiedBy: {
    type: DataTypes.STRING,
    allowNull: true
  }
});

// --- Announcement Model ---
export const Announcement = sequelize.define('Announcement', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  author: {
    type: DataTypes.STRING,
    allowNull: false
  },
  date: {
    type: DataTypes.DATEONLY,
    allowNull: false
  },
  targetRole: {
    type: DataTypes.STRING, // 'all', 'scholar', 'mentor', 'teacher'
    defaultValue: 'all'
  },
  targetCohortId: {
    type: DataTypes.INTEGER, // specific cohort or null for all cohorts
    allowNull: true
  }
});

// --- Notification Model ---
export const Notification = sequelize.define('Notification', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  title: {
    type: DataTypes.STRING,
    allowNull: false
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  isRead: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  type: {
    type: DataTypes.STRING, // e.g., 'announcement', 'grading', 'system'
    defaultValue: 'system'
  },
  link: {
    type: DataTypes.STRING,
    allowNull: true
  }
});

// --- Cohort Model ---
export const Cohort = sequelize.define('Cohort', {
  id: {
    type: DataTypes.INTEGER,
    autoIncrement: true,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  scholars: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  progress: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  status: {
    type: DataTypes.STRING,
    defaultValue: 'Active'
  },
  attendance: {
    type: DataTypes.INTEGER,
    defaultValue: 90
  },
  university: {
    type: DataTypes.STRING,
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  }
});

const programTimestamps = {
  timestamps: true,
  underscored: true
};

export const ProgramReport = sequelize.define('ProgramReport', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_id'
  },
  title: {
    type: DataTypes.STRING(160),
    allowNull: false
  },
  content: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Pending'
  },
  staffFeedback: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'staff_feedback'
  }
}, { ...programTimestamps, tableName: 'program_reports' });

export const ProgramAcademicResult = sequelize.define('ProgramAcademicResult', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_id'
  },
  school: {
    type: DataTypes.STRING(160),
    allowNull: false
  },
  campus: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  combination: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  yearLevel: {
    type: DataTypes.STRING(60),
    allowNull: true,
    field: 'year_level'
  },
  academicYear: {
    type: DataTypes.STRING(30),
    allowNull: false,
    field: 'academic_year'
  },
  term: {
    type: DataTypes.STRING(80),
    allowNull: false
  },
  subject: {
    type: DataTypes.STRING(120),
    allowNull: false
  },
  score: {
    type: DataTypes.FLOAT,
    allowNull: false,
    validate: { min: 0 }
  },
  maxScore: {
    type: DataTypes.FLOAT,
    allowNull: false,
    field: 'max_score',
    validate: { min: 0.000001 }
  },
  totalCredits: {
    type: DataTypes.FLOAT,
    allowNull: false,
    defaultValue: 0,
    field: 'total_credits',
    validate: { min: 0 }
  },
  averageScore: {
    type: DataTypes.FLOAT,
    allowNull: true,
    field: 'average_score'
  },
  overallAggregate: {
    type: DataTypes.STRING(10),
    allowNull: true,
    field: 'overall_aggregate'
  },
  verdict: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Pending'
  },
  staffFeedback: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'staff_feedback'
  }
}, { ...programTimestamps, tableName: 'program_academic_results' });

export const ProgramAcademicModule = sequelize.define('ProgramAcademicModule', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  academicResultId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'academic_result_id'
  },
  moduleCode: {
    type: DataTypes.STRING(60),
    allowNull: false,
    field: 'module_code'
  },
  moduleName: {
    type: DataTypes.STRING(160),
    allowNull: true,
    field: 'module_name'
  },
  credits: {
    type: DataTypes.FLOAT,
    allowNull: false,
    defaultValue: 0,
    validate: { min: 0 }
  },
  marks: {
    type: DataTypes.FLOAT,
    allowNull: false,
    validate: { min: 0 }
  },
  maxMarks: {
    type: DataTypes.FLOAT,
    allowNull: false,
    defaultValue: 100,
    field: 'max_marks',
    validate: { min: 0.000001 }
  },
  aggregate: {
    type: DataTypes.STRING(10),
    allowNull: false
  },
  sortOrder: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'sort_order'
  }
}, { ...programTimestamps, tableName: 'program_academic_modules' });

export const ProgramModuleTemplate = sequelize.define('ProgramModuleTemplate', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(160),
    allowNull: false
  },
  school: {
    type: DataTypes.STRING(160),
    allowNull: false,
    defaultValue: 'University of Rwanda'
  },
  campus: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  combination: {
    type: DataTypes.STRING(120),
    allowNull: true
  },
  yearLevel: {
    type: DataTypes.STRING(60),
    allowNull: true,
    field: 'year_level'
  },
  term: {
    type: DataTypes.STRING(80),
    allowNull: true
  },
  modulesJson: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: '[]',
    field: 'modules_json'
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'created_by_id'
  }
}, { ...programTimestamps, tableName: 'program_module_templates' });

export const ProgramFriendlyWeek = sequelize.define('ProgramFriendlyWeek', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryOneId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_one_id'
  },
  beneficiaryTwoId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_two_id'
  },
  weekStart: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'week_start'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Pending'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, { ...programTimestamps, tableName: 'program_friendly_weeks' });

export const ProgramMentorship = sequelize.define('ProgramMentorship', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_id'
  },
  cohortId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cohort_id'
  },
  mentorName: {
    type: DataTypes.STRING(150),
    allowNull: false,
    field: 'mentor_name'
  },
  goal: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  nextSession: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'next_session'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Pending'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, { ...programTimestamps, tableName: 'program_mentorships' });

export const ProgramAssistance = sequelize.define('ProgramAssistance', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_id'
  },
  supportType: {
    type: DataTypes.STRING(100),
    allowNull: false,
    field: 'support_type'
  },
  amount: {
    type: DataTypes.FLOAT,
    allowNull: false,
    defaultValue: 0,
    validate: { min: 0 }
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'RWF'
  },
  supportDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'support_date'
  },
  details: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'Disbursed'
  },
  disbursementMethod: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'MTN Mobile Money',
    field: 'disbursement_method'
  },
  recipientAccount: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: '',
    field: 'recipient_account'
  },
  referenceNumber: {
    type: DataTypes.STRING(100),
    allowNull: true,
    defaultValue: '',
    field: 'reference_number'
  },
  disbursedBy: {
    type: DataTypes.STRING(150),
    allowNull: false,
    defaultValue: 'Generation Rise Foundation',
    field: 'disbursed_by'
  },
  receivedConfirmed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'received_confirmed'
  },
  confirmedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'confirmed_at'
  },
  confirmationNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'confirmation_notes'
  }
}, { ...programTimestamps, tableName: 'program_assistance' });

export const ProgramSupportRequest = sequelize.define('ProgramSupportRequest', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  beneficiaryId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'beneficiary_id'
  },
  category: {
    type: DataTypes.STRING(100),
    allowNull: false,
    defaultValue: 'General Support'
  },
  situation: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  problem: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  status: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'Pending'
  },
  staffNotes: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'staff_notes'
  },
  attachmentName: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'attachment_name'
  },
  attachmentStorageKey: {
    type: DataTypes.STRING(80),
    allowNull: true,
    field: 'attachment_storage_key'
  },
  attachmentContentType: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'attachment_content_type'
  },
  attachmentFileSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'attachment_file_size'
  }
}, { ...programTimestamps, tableName: 'program_support_requests' });

export const ProgramAttachment = sequelize.define('ProgramAttachment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  reportId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'report_id'
  },
  academicResultId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'academic_result_id'
  },
  uploadedById: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'uploaded_by_id'
  },
  fileName: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'file_name'
  },
  storageKey: {
    type: DataTypes.STRING(80),
    allowNull: false,
    unique: true,
    field: 'storage_key'
  },
  contentType: {
    type: DataTypes.STRING(120),
    allowNull: false,
    field: 'content_type'
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'file_size'
  }
}, {
  ...programTimestamps,
  tableName: 'program_attachments',
  validate: {
    exactlyOneRecord() {
      if (Boolean(this.reportId) === Boolean(this.academicResultId)) {
        throw new Error('Attachment must belong to exactly one record.');
      }
    }
  }
});

export const MentorshipSession = sequelize.define('MentorshipSession', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  createdById: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'created_by_id'
  },
  mentorName: {
    type: DataTypes.STRING(150),
    allowNull: false,
    field: 'mentor_name'
  },
  programName: {
    type: DataTypes.STRING(160),
    allowNull: false,
    field: 'program_name'
  },
  title: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  goal: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  deliveryMode: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'face_to_face',
    field: 'delivery_mode' // 'face_to_face' | 'online'
  },
  venue: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  liveSessionId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'live_session_id'
  },
  scheduledAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'scheduled_at'
  },
  cohortIdsJson: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: '[]',
    field: 'cohort_ids_json'
  },
  scholarIdsJson: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: '[]',
    field: 'scholar_ids_json'
  },
  hasAssignment: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'has_assignment'
  },
  assignmentTitle: {
    type: DataTypes.STRING(200),
    allowNull: true,
    field: 'assignment_title'
  },
  assignmentInstructions: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'assignment_instructions'
  },
  assignmentDueDate: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'assignment_due_date'
  },
  assignmentGradingOptional: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true,
    field: 'assignment_grading_optional'
  },
  assignmentMaxScore: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 100,
    field: 'assignment_max_score'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Scheduled' // 'Scheduled' | 'Completed' | 'Cancelled'
  },
  reminderDayBeforeSent: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'reminder_day_before_sent'
  },
  reminderDayBeforeSentAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'reminder_day_before_sent_at'
  },
  reminderExactTimeSent: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'reminder_exact_time_sent'
  },
  reminderExactTimeSentAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'reminder_exact_time_sent_at'
  },
  reminderLogsJson: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: '[]',
    field: 'reminder_logs_json'
  }
}, { ...programTimestamps, tableName: 'mentorship_sessions' });

export const MentorshipMaterial = sequelize.define('MentorshipMaterial', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'session_id'
  },
  uploadedById: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'uploaded_by_id'
  },
  category: {
    type: DataTypes.STRING(30),
    allowNull: false,
    defaultValue: 'reference' // 'reference' | 'assignment_brief'
  },
  fileName: {
    type: DataTypes.STRING(255),
    allowNull: false,
    field: 'file_name'
  },
  storageKey: {
    type: DataTypes.STRING(120),
    allowNull: false,
    unique: true,
    field: 'storage_key'
  },
  contentType: {
    type: DataTypes.STRING(120),
    allowNull: false,
    field: 'content_type'
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: false,
    field: 'file_size'
  }
}, { ...programTimestamps, tableName: 'mentorship_materials' });

export const MentorshipAttendance = sequelize.define('MentorshipAttendance', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'session_id'
  },
  scholarId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'scholar_id'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'present' // 'present' | 'late' | 'absent' | 'excused'
  },
  notes: {
    type: DataTypes.STRING(300),
    allowNull: true
  },
  markedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'marked_by_id'
  }
}, {
  ...programTimestamps,
  tableName: 'mentorship_attendance',
  indexes: [{ unique: true, fields: ['session_id', 'scholar_id'] }]
});

export const MentorshipSubmission = sequelize.define('MentorshipSubmission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'session_id'
  },
  scholarId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'scholar_id'
  },
  fileName: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'file_name'
  },
  storageKey: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'storage_key'
  },
  contentType: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'content_type'
  },
  fileSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'file_size'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  score: {
    type: DataTypes.FLOAT,
    allowNull: true
  },
  feedback: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'submitted' // 'submitted' | 'reviewed' | 'graded'
  },
  submittedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW,
    field: 'submitted_at'
  },
  reviewedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'reviewed_at'
  },
  reviewedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'reviewed_by_id'
  }
}, {
  ...programTimestamps,
  tableName: 'mentorship_submissions',
  indexes: [{ unique: true, fields: ['session_id', 'scholar_id'] }]
});

// --- Live Classroom Models (Native WebRTC P2P + Socket.IO) ---
export const LiveSession = sequelize.define('LiveSession', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  hostId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'host_id'
  },
  cohortId: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'cohort_id'
  },
  title: {
    type: DataTypes.STRING(255),
    allowNull: false
  },
  topic: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  type: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'GROUP' // 'ONE_ON_ONE' | 'GROUP'
  },
  broadcastMode: {
    type: DataTypes.STRING(24),
    allowNull: false,
    defaultValue: 'INTERACTIVE', // 'INTERACTIVE' | 'WEBINAR' | 'HLS'
    field: 'broadcast_mode'
  },
  hlsPlaybackUrl: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'hls_playback_url'
  },
  hlsEgressId: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'hls_egress_id'
  },
  stageSpeakerIdsJson: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'stage_speaker_ids_json'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'UPCOMING' // 'UPCOMING' | 'LIVE' | 'ENDED'
  },
  scheduledAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'scheduled_at'
  },
  startedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'started_at'
  },
  endedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'ended_at'
  }
}, {
  ...programTimestamps,
  tableName: 'live_sessions',
  indexes: [{ fields: ['host_id', 'status'] }]
});

export const LiveSessionParticipant = sequelize.define('LiveSessionParticipant', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  sessionId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'session_id'
  },
  scholarId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'scholar_id'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'INVITED' // 'INVITED' | 'JOINED' | 'LEFT' | 'REMOVED'
  },
  joinedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'joined_at'
  },
  leftAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'left_at'
  }
}, {
  ...programTimestamps,
  tableName: 'live_session_participants',
  indexes: [
    { unique: true, fields: ['session_id', 'scholar_id'] },
    { fields: ['scholar_id', 'status'] },
    { fields: ['session_id'] }
  ]
});

export const SchoolMeetingReport = sequelize.define('SchoolMeetingReport', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  collaboratorId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'collaborator_id'
  },
  schoolName: {
    type: DataTypes.STRING(180),
    allowNull: false,
    field: 'school_name'
  },
  programName: {
    type: DataTypes.STRING(160),
    allowNull: false,
    defaultValue: 'School Volunteering Program',
    field: 'program_name'
  },
  meetingTitle: {
    type: DataTypes.STRING(200),
    allowNull: false,
    field: 'meeting_title'
  },
  meetingDate: {
    type: DataTypes.DATEONLY,
    allowNull: false,
    field: 'meeting_date'
  },
  attendeesCount: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0,
    field: 'attendees_count'
  },
  summary: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  keyOutcomes: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'key_outcomes'
  },
  challenges: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  nextSteps: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'next_steps'
  },
  attachmentName: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'attachment_name'
  },
  attachmentStorageKey: {
    type: DataTypes.STRING(255),
    allowNull: true,
    field: 'attachment_storage_key'
  },
  attachmentContentType: {
    type: DataTypes.STRING(120),
    allowNull: true,
    field: 'attachment_content_type'
  },
  attachmentSize: {
    type: DataTypes.INTEGER,
    allowNull: true,
    field: 'attachment_size'
  },
  status: {
    type: DataTypes.STRING(20),
    allowNull: false,
    defaultValue: 'Submitted' // 'Submitted' | 'Reviewed' | 'Follow-up'
  },
  adminFeedback: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'admin_feedback'
  },
  reviewedById: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'reviewed_by_id'
  },
  reviewedAt: {
    type: DataTypes.DATE,
    allowNull: true,
    field: 'reviewed_at'
  }
}, {
  ...programTimestamps,
  tableName: 'school_meeting_reports',
  indexes: [
    { fields: ['collaborator_id', 'meeting_date'] },
    { fields: ['school_name', 'status'] }
  ]
});

// --- Associations ---
User.hasMany(Submission, { foreignKey: 'scholarId', as: 'submissions' });
Submission.belongsTo(User, { foreignKey: 'scholarId', as: 'scholar' });

User.belongsTo(User, { as: 'mentor', foreignKey: 'assignedMentorId' });
User.hasMany(User, { as: 'assignedScholars', foreignKey: 'assignedMentorId' });

Lesson.hasMany(Submission, { foreignKey: 'lessonId', as: 'submissions' });
Submission.belongsTo(Lesson, { foreignKey: 'lessonId', as: 'lesson' });

User.hasMany(Attendance, { foreignKey: 'scholarId', as: 'attendanceRecords' });
Attendance.belongsTo(User, { foreignKey: 'scholarId', as: 'scholar' });

Cohort.hasMany(User, { foreignKey: 'cohortId', as: 'scholarsList' });
User.belongsTo(Cohort, { foreignKey: 'cohortId', as: 'cohort' });

User.hasMany(Notification, { foreignKey: 'userId', as: 'notifications' });
Notification.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(ProgramReport, { foreignKey: 'beneficiaryId', as: 'programReports' });
ProgramReport.belongsTo(User, { foreignKey: 'beneficiaryId', as: 'beneficiary' });
ProgramReport.hasMany(ProgramAttachment, { foreignKey: 'reportId', as: 'attachments' });
ProgramAttachment.belongsTo(ProgramReport, { foreignKey: 'reportId', as: 'report' });

User.hasMany(ProgramAcademicResult, { foreignKey: 'beneficiaryId', as: 'programAcademicResults' });
ProgramAcademicResult.belongsTo(User, { foreignKey: 'beneficiaryId', as: 'beneficiary' });
ProgramAcademicResult.hasMany(ProgramAcademicModule, {
  foreignKey: 'academicResultId',
  as: 'modules',
  onDelete: 'CASCADE',
  hooks: true
});
ProgramAcademicModule.belongsTo(ProgramAcademicResult, { foreignKey: 'academicResultId', as: 'academicResult' });
ProgramAcademicResult.hasMany(ProgramAttachment, { foreignKey: 'academicResultId', as: 'attachments' });
ProgramAttachment.belongsTo(ProgramAcademicResult, { foreignKey: 'academicResultId', as: 'academicResult' });
ProgramAttachment.belongsTo(User, { foreignKey: 'uploadedById', as: 'uploadedBy' });

User.hasMany(ProgramModuleTemplate, { foreignKey: 'createdById', as: 'academicTemplates' });
ProgramModuleTemplate.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });

User.hasMany(ProgramFriendlyWeek, { foreignKey: 'beneficiaryOneId', as: 'friendlyWeeksAsFirst' });
User.hasMany(ProgramFriendlyWeek, { foreignKey: 'beneficiaryTwoId', as: 'friendlyWeeksAsSecond' });
ProgramFriendlyWeek.belongsTo(User, { foreignKey: 'beneficiaryOneId', as: 'beneficiaryOne' });
ProgramFriendlyWeek.belongsTo(User, { foreignKey: 'beneficiaryTwoId', as: 'beneficiaryTwo' });

User.hasMany(ProgramMentorship, { foreignKey: 'beneficiaryId', as: 'programMentorships' });
ProgramMentorship.belongsTo(User, { foreignKey: 'beneficiaryId', as: 'beneficiary' });
Cohort.hasMany(ProgramMentorship, { foreignKey: 'cohortId', as: 'programMentorships' });
ProgramMentorship.belongsTo(Cohort, { foreignKey: 'cohortId', as: 'cohort' });

User.hasMany(ProgramAssistance, { foreignKey: 'beneficiaryId', as: 'programAssistance' });
ProgramAssistance.belongsTo(User, { foreignKey: 'beneficiaryId', as: 'beneficiary' });

User.hasMany(ProgramSupportRequest, { foreignKey: 'beneficiaryId', as: 'supportRequests' });
ProgramSupportRequest.belongsTo(User, { foreignKey: 'beneficiaryId', as: 'beneficiary' });

User.hasMany(MentorshipSession, { foreignKey: 'createdById', as: 'createdMentorshipSessions' });
MentorshipSession.belongsTo(User, { foreignKey: 'createdById', as: 'createdBy' });
MentorshipSession.belongsTo(LiveSession, { foreignKey: 'liveSessionId', as: 'liveSession' });
LiveSession.hasOne(MentorshipSession, { foreignKey: 'liveSessionId', as: 'mentorshipSession' });

MentorshipSession.hasMany(MentorshipMaterial, { foreignKey: 'sessionId', as: 'materials', onDelete: 'CASCADE', hooks: true });
MentorshipMaterial.belongsTo(MentorshipSession, { foreignKey: 'sessionId', as: 'session' });
MentorshipMaterial.belongsTo(User, { foreignKey: 'uploadedById', as: 'uploadedBy' });

MentorshipSession.hasMany(MentorshipAttendance, { foreignKey: 'sessionId', as: 'attendanceRecords', onDelete: 'CASCADE', hooks: true });
MentorshipAttendance.belongsTo(MentorshipSession, { foreignKey: 'sessionId', as: 'session' });
MentorshipAttendance.belongsTo(User, { foreignKey: 'scholarId', as: 'scholar' });

MentorshipSession.hasMany(MentorshipSubmission, { foreignKey: 'sessionId', as: 'submissions', onDelete: 'CASCADE', hooks: true });
MentorshipSubmission.belongsTo(MentorshipSession, { foreignKey: 'sessionId', as: 'session' });
MentorshipSubmission.belongsTo(User, { foreignKey: 'scholarId', as: 'scholar' });
MentorshipSubmission.belongsTo(User, { foreignKey: 'reviewedById', as: 'reviewedBy' });

User.hasMany(LiveSession, { foreignKey: 'hostId', as: 'hostedLiveSessions' });
LiveSession.belongsTo(User, { foreignKey: 'hostId', as: 'host' });
Cohort.hasMany(LiveSession, { foreignKey: 'cohortId', as: 'liveSessions' });
LiveSession.belongsTo(Cohort, { foreignKey: 'cohortId', as: 'cohort' });
LiveSession.hasMany(LiveSessionParticipant, { foreignKey: 'sessionId', as: 'participants', onDelete: 'CASCADE', hooks: true });
LiveSessionParticipant.belongsTo(LiveSession, { foreignKey: 'sessionId', as: 'session' });
User.hasMany(LiveSessionParticipant, { foreignKey: 'scholarId', as: 'liveParticipations', onDelete: 'CASCADE', hooks: true });
LiveSessionParticipant.belongsTo(User, { foreignKey: 'scholarId', as: 'scholar' });

User.hasMany(SchoolMeetingReport, { foreignKey: 'collaboratorId', as: 'schoolMeetingReports', onDelete: 'CASCADE', hooks: true });
SchoolMeetingReport.belongsTo(User, { foreignKey: 'collaboratorId', as: 'collaborator' });
SchoolMeetingReport.belongsTo(User, { foreignKey: 'reviewedById', as: 'reviewedBy' });

export default {
  User, Lesson, Submission, Message, Attendance, Announcement, Notification, Cohort,
  ProgramReport, ProgramAcademicResult, ProgramAcademicModule, ProgramModuleTemplate,
  ProgramFriendlyWeek, ProgramMentorship, ProgramAssistance, ProgramSupportRequest, ProgramAttachment,
  MentorshipSession, MentorshipMaterial, MentorshipAttendance, MentorshipSubmission,
  LiveSession, LiveSessionParticipant, SchoolMeetingReport,
  ChatPreference, ChatReport, ChatAuditLog, ChatChannelSetting
};
