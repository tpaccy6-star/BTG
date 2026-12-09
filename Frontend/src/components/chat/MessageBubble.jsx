import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  CornerUpRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Pin,
  Reply,
  RotateCcw,
  ShieldAlert,
  Star,
  Trash2,
  X
} from 'lucide-react';
import VoiceMessagePlayer from './VoiceMessagePlayer';
import {
  formatFileSize,
  formatMessageTime,
  isExternalUrl,
  isImageAttachment,
  isPdfAttachment,
  triggerHaptic
} from './chatUtils';

function BlurUpImage({ src, alt, onClick, uploadProgress, onCancelUpload }) {
  const [loaded, setLoaded] = useState(false);
  const isUploading = typeof uploadProgress === 'number' && uploadProgress >= 0 && uploadProgress < 100;

  return (
    <div className="relative overflow-hidden rounded-xl bg-slate-200 dark:bg-slate-800 mb-1.5 min-h-[120px] w-full max-w-[min(74vw,320px)]">
      <img
        src={src}
        alt={alt || 'Chat attachment'}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onClick={(e) => {
          e.stopPropagation();
          if (!isUploading) onClick?.();
        }}
        className={`w-full max-h-72 object-cover cursor-pointer transition-all duration-300 ${
          loaded ? 'blur-0 scale-100 opacity-100' : 'blur-md scale-105 opacity-75'
        }`}
      />
      {isUploading && (
        <div className="absolute inset-0 bg-black/45 flex flex-col items-center justify-center gap-1.5">
          <div className="relative w-12 h-12 flex items-center justify-center">
            <svg className="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="18" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="3.5" />
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="#25d366"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={113}
                strokeDashoffset={113 - (113 * uploadProgress) / 100}
              />
            </svg>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCancelUpload?.();
              }}
              aria-label="Cancel upload"
              className="absolute inset-0 flex items-center justify-center text-white hover:scale-110 transition-transform"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <span className="text-[11px] font-bold text-white tabular-nums">{uploadProgress}%</span>
        </div>
      )}
    </div>
  );
}

function renderFormattedText(text, searchQuery, isActiveSearchMatch, onOpenExternalLink) {
  if (!text) return null;
  const urlPattern = /(https?:\/\/[^\s<>"']+)/gi;
  const parts = String(text).split(urlPattern);

  const highlightString = (str, keyPrefix) => {
    const q = (searchQuery || '').trim();
    if (!q) return str;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(${escaped})`, 'gi');
    const segments = str.split(regex);
    return segments.map((seg, i) =>
      i % 2 === 1 ? (
        <mark
          key={`${keyPrefix}-m-${i}`}
          className={`px-0.5 rounded ${
            isActiveSearchMatch
              ? 'bg-amber-400 text-slate-950 font-bold ring-1 ring-amber-600'
              : 'bg-yellow-300/90 text-slate-900'
          }`}
        >
          {seg}
        </mark>
      ) : (
        seg
      )
    );
  };

  return parts.map((part, idx) => {
    if (/^https?:\/\//i.test(part)) {
      return (
        <a
          key={`url-${idx}`}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => {
            e.stopPropagation();
            if (isExternalUrl(part) && onOpenExternalLink) {
              e.preventDefault();
              onOpenExternalLink(part);
            }
          }}
          className="underline decoration-current/60 underline-offset-2 text-sky-700 dark:text-sky-300 hover:opacity-80 break-all"
        >
          {highlightString(part, `u-${idx}`)}
        </a>
      );
    }
    return <React.Fragment key={`t-${idx}`}>{highlightString(part, `t-${idx}`)}</React.Fragment>;
  });
}

export default function MessageBubble({
  message,
  isMine,
  isGroup,
  groupMemberCount = 2,
  isFirstInGroup,
  isLastInGroup,
  currentUserId,
  palette = 'whatsapp',
  fontSize = 'md',
  searchQuery = '',
  isActiveSearchMatch = false,
  isHighlighted = false,
  multiSelectMode = false,
  isSelected = false,
  onToggleSelect,
  onOpenContextMenu,
  onReply,
  onToggleReaction,
  onOpenReactionDetails,
  onJumpToMessage,
  onOpenImageLightbox,
  onOpenExternalLink,
  onRetryFailed,
  onDeleteFailed,
  onCancelUpload
}) {
  const [swipeOffset, setSwipeOffset] = useState(0);
  const touchStartRef = useRef(null);
  const longPressTimerRef = useRef(null);
  const chipPressTimerRef = useRef(null);
  const swipedReplyTriggeredRef = useRef(false);

  const isDeleted = Boolean(message.deletedForAll || message.deletedByModerator);
  const isSending = message.clientStatus === 'sending' || message.clientStatus === 'queued';
  const isFailed = message.clientStatus === 'failed';

  const textSizeClass =
    fontSize === 'sm' ? 'text-[13px]' : fontSize === 'lg' ? 'text-[16px]' : 'text-[14.2px]';

  // Bubble surface colors (WhatsApp Green vs Rise Her Navy & Gold — Point 100)
  const bubbleColors = isMine
    ? palette === 'riseher'
      ? 'bg-[#1a365f] text-white dark:bg-[#1e3d6b] dark:text-[#f8fafc] border border-[#fdc306]/35'
      : 'bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]'
    : palette === 'riseher'
      ? 'bg-white text-[#10284b] dark:bg-[#1b2b42] dark:text-[#f1f5f9] border border-[#1a365f]/15 dark:border-[#2c405b]'
      : 'bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]';

  const senderNameColor = palette === 'riseher'
    ? 'text-[#1a365f] dark:text-[#fdc306]'
    : 'text-[#008069] dark:text-[#53bdeb]';

  const cornerClass = isMine
    ? `${isFirstInGroup ? 'rounded-2xl rounded-tr-[4px]' : 'rounded-2xl'}`
    : `${isFirstInGroup ? 'rounded-2xl rounded-tl-[4px]' : 'rounded-2xl'}`;

  // Tick state computation (Points 51, 52, 57)
  const renderTicks = () => {
    if (!isMine || isDeleted) return null;
    if (isFailed) {
      return <AlertCircle className="w-3.5 h-3.5 text-rose-500" aria-label="Failed to send" />;
    }
    if (isSending) {
      return <Clock className="w-3.5 h-3.5 opacity-65" aria-label="Sending" />;
    }

    const readByOthers = (message.readBy || []).filter((r) => r.userId !== currentUserId);
    const deliveredToOthers = (message.deliveredTo || []).filter((d) => d.userId !== currentUserId);

    const isRead = isGroup
      ? groupMemberCount > 1 && readByOthers.length >= Math.max(1, groupMemberCount - 1)
      : readByOthers.length > 0;
    const isDelivered = isRead || deliveredToOthers.length > 0;

    if (isRead) {
      return (
        <CheckCheck
          className={`w-3.5 h-3.5 ${palette === 'riseher' ? 'text-[#fdc306]' : 'text-[#53bdeb]'}`}
          aria-label="Read"
        />
      );
    }
    if (isDelivered) {
      return <CheckCheck className="w-3.5 h-3.5 opacity-65" aria-label="Delivered" />;
    }
    return <Check className="w-3.5 h-3.5 opacity-65" aria-label="Sent" />;
  };

  // Touch handlers: Long-press (Point 21) + Swipe right to reply (Point 94)
  const handleTouchStart = (e) => {
    if (multiSelectMode || isDeleted || isFailed) return;
    const touch = e.touches?.[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    swipedReplyTriggeredRef.current = false;

    clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      triggerHaptic(18);
      onOpenContextMenu?.(message, { x: touch.clientX, y: touch.clientY });
    }, 450);
  };

  const handleTouchMove = (e) => {
    const touch = e.touches?.[0];
    if (!touch || !touchStartRef.current) return;
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) {
      clearTimeout(longPressTimerRef.current);
    }
    if (dx > 12 && Math.abs(dy) < 28) {
      const clamped = Math.min(72, dx);
      setSwipeOffset(clamped);
      if (clamped >= 52 && !swipedReplyTriggeredRef.current) {
        swipedReplyTriggeredRef.current = true;
        triggerHaptic(14);
      }
    }
  };

  const handleTouchEnd = () => {
    clearTimeout(longPressTimerRef.current);
    if (swipeOffset >= 52) {
      onReply?.(message);
    }
    setSwipeOffset(0);
    touchStartRef.current = null;
  };

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, users]) => Array.isArray(users) && users.length > 0
  );

  const attachments = Array.isArray(message.attachments) ? message.attachments : [];

  return (
    <div
      id={`chat-msg-${message.id}`}
      data-message-id={message.id}
      onClick={() => {
        if (multiSelectMode) onToggleSelect?.(message.id);
      }}
      className={`group/msg relative flex items-end gap-2 px-1 sm:px-2 transition-colors rounded-xl ${
        isMine ? 'justify-end' : 'justify-start'
      } ${isFirstInGroup ? 'mt-2.5' : 'mt-0.5'} ${
        isSelected ? 'bg-emerald-500/15 dark:bg-emerald-400/15 py-1' : ''
      } ${isHighlighted ? 'chat-msg-highlight-flash' : ''}`}
    >
      {/* Multi-select checkbox (Point 34) */}
      {multiSelectMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(message.id);
          }}
          aria-label={isSelected ? 'Deselect message' : 'Select message'}
          className={`self-center w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
            isSelected
              ? 'bg-[#00a884] border-[#00a884] text-white'
              : 'border-slate-400 dark:border-slate-500 bg-white/80 dark:bg-[#202c33]'
          }`}
        >
          {isSelected && <Check className="w-3.5 h-3.5" />}
        </button>
      )}

      {/* Swipe-to-reply visual cue (Point 94) */}
      {swipeOffset > 12 && (
        <div
          className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/20 dark:bg-white/15 flex items-center justify-center text-slate-700 dark:text-white pointer-events-none"
          style={{ opacity: Math.min(1, swipeOffset / 52) }}
        >
          <Reply className="w-4 h-4" />
        </div>
      )}

      <div
        onContextMenu={(e) => {
          if (multiSelectMode) return;
          e.preventDefault();
          onOpenContextMenu?.(message, { x: e.clientX, y: e.clientY });
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        style={{
          transform: swipeOffset ? `translateX(${swipeOffset}px)` : undefined,
          transition: swipeOffset ? 'none' : 'transform 160ms ease-out'
        }}
        className={`relative max-w-[85%] sm:max-w-[72%] px-3 pt-2 pb-1.5 shadow-[0_1px_1px_rgba(11,20,26,0.13)] ${bubbleColors} ${cornerClass} ${
          reactionEntries.length > 0 ? 'mb-3.5' : ''
        }`}
      >
        {/* Desktop hover action arrow (Point 21) */}
        {!multiSelectMode && !isFailed && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              onOpenContextMenu?.(message, { x: rect.left, y: rect.bottom + 4 });
            }}
            aria-label="Message actions"
            className={`opacity-0 group-hover/msg:opacity-100 focus:opacity-100 absolute top-1 right-1 z-10 w-7 h-7 rounded-full flex items-center justify-center transition-opacity shadow-sm ${
              isMine && palette === 'riseher'
                ? 'bg-[#10284b]/90 text-white hover:bg-[#10284b]'
                : 'bg-white/90 dark:bg-[#202c33]/95 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#2a3942]'
            }`}
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        )}

        {/* Forwarded tag (Point 31) */}
        {message.forwarded && !isDeleted && (
          <div className="flex items-center gap-1 text-[11px] italic opacity-70 mb-1 pr-5">
            <CornerUpRight className="w-3 h-3" />
            <span>Forwarded</span>
          </div>
        )}

        {/* Sender name in group/cohort chats */}
        {isGroup && !isMine && isFirstInGroup && (
          <p className={`text-[12px] font-bold mb-0.5 pr-6 ${senderNameColor}`}>
            {message.senderName}
          </p>
        )}

        {/* Quoted Reply Block (Points 22, 67) */}
        {message.replySnapshot && !isDeleted && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onJumpToMessage?.(message.replySnapshot.id || message.replyToId);
            }}
            className={`w-full text-left mb-1.5 px-2.5 py-1.5 rounded-lg border-l-4 transition-opacity hover:opacity-90 ${
              isMine && palette === 'riseher'
                ? 'bg-white/10 border-[#fdc306] text-white'
                : 'bg-black/5 dark:bg-black/25 border-[#00a884] text-inherit'
            }`}
          >
            <p className="text-[11px] font-bold truncate opacity-90">
              {message.replySnapshot.senderName}
            </p>
            <p className="text-[12px] opacity-75 line-clamp-2 break-words">
              {message.replySnapshot.content || 'Attachment'}
            </p>
          </button>
        )}

        {/* Deleted / Moderator Deleted placeholder (Points 28, 89) */}
        {isDeleted ? (
          <div className="flex items-center gap-1.5 italic text-[13.5px] opacity-70 pr-6 py-0.5">
            {message.deletedByModerator ? (
              <>
                <ShieldAlert className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  Removed by moderator
                  {message.moderatorReason ? ` · ${message.moderatorReason}` : ''}
                </span>
              </>
            ) : (
              <>
                <Ban className="w-3.5 h-3.5 shrink-0" />
                <span>This message was deleted</span>
              </>
            )}
          </div>
        ) : (
          <>
            {/* Media & Document Attachments (Points 37, 38, 41, 47, 48, 50) */}
            {attachments.length > 0 && (
              <div className="space-y-1.5 mb-1">
                {attachments.map((att, idx) => {
                  const isImg = isImageAttachment(att);
                  const isPdf = isPdfAttachment(att);
                  const isVoice = att.kind === 'voice' || String(att.mimeType || '').startsWith('audio/');
                  const fileLabel = att.fileName || att.name || (isPdf ? 'PDF Document' : 'Document');
                  const mediaUrl = att.url || att.previewUrl;

                  if (isImg) {
                    return (
                      <BlurUpImage
                        key={mediaUrl || idx}
                        src={att.previewUrl || att.url}
                        alt={fileLabel}
                        uploadProgress={message.uploadProgress}
                        onCancelUpload={() => onCancelUpload?.(message)}
                        onClick={() => onOpenImageLightbox?.(mediaUrl, message)}
                      />
                    );
                  }

                  if (isVoice) {
                    return (
                      <VoiceMessagePlayer
                        key={mediaUrl || idx}
                        attachment={att}
                        isMine={isMine}
                        palette={palette}
                      />
                    );
                  }

                  return (
                    <div
                      key={mediaUrl || idx}
                      onClick={(e) => {
                        if (isPdf && mediaUrl) {
                          e.stopPropagation();
                          onOpenImageLightbox?.(mediaUrl, message);
                        }
                      }}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border transition-colors ${
                        isPdf && mediaUrl ? 'cursor-pointer hover:opacity-95' : ''
                      } ${
                        isMine && palette === 'riseher'
                          ? 'bg-white/10 border-white/15'
                          : 'bg-black/5 dark:bg-black/25 border-black/10 dark:border-white/10'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0 ${
                          isPdf
                            ? 'bg-rose-500/15 dark:bg-rose-500/25 text-rose-600 dark:text-rose-300'
                            : 'bg-[#00a884]/15 dark:bg-[#00a884]/25 text-[#008069] dark:text-[#25d366]'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                        {isPdf && <span className="text-[8px] font-black leading-none mt-0.5">PDF</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold truncate">{fileLabel}</p>
                        <p className="text-[11px] opacity-70">
                          {isPdf ? 'PDF · Tap to view' : 'Document'}
                          {att.size ? ` · ${formatFileSize(att.size)}` : ''}
                        </p>
                      </div>
                      {isPdf && mediaUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenImageLightbox?.(mediaUrl, message);
                          }}
                          aria-label={`View ${fileLabel}`}
                          title="Open PDF viewer"
                          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors shrink-0"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      {att.url && (
                        <a
                          href={att.url}
                          download={fileLabel}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Download ${fileLabel}`}
                          title="Download"
                          className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors shrink-0"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Text body / caption */}
            {message.content && (
              <p className={`${textSizeClass} leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] pr-2`}>
                {renderFormattedText(
                  message.content,
                  searchQuery,
                  isActiveSearchMatch,
                  onOpenExternalLink
                )}
              </p>
            )}

            {/* Link Preview Card (Points 45, 86) */}
            {message.linkPreview?.url && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (isExternalUrl(message.linkPreview.url) && onOpenExternalLink) {
                    onOpenExternalLink(message.linkPreview.url);
                  } else {
                    window.open(message.linkPreview.url, '_blank', 'noopener,noreferrer');
                  }
                }}
                className={`mt-1.5 w-full text-left rounded-xl overflow-hidden border flex flex-col transition-opacity hover:opacity-90 ${
                  isMine && palette === 'riseher'
                    ? 'bg-white/10 border-white/15'
                    : 'bg-black/5 dark:bg-black/25 border-black/10 dark:border-white/10'
                }`}
              >
                {message.linkPreview.image && (
                  <img
                    src={message.linkPreview.image}
                    alt=""
                    loading="lazy"
                    className="w-full h-28 object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}
                <div className="p-2.5">
                  <p className="text-xs font-bold line-clamp-1">{message.linkPreview.title || message.linkPreview.domain || message.linkPreview.host}</p>
                  {message.linkPreview.description && (
                    <p className="text-[11px] opacity-75 line-clamp-2 mt-0.5">
                      {message.linkPreview.description}
                    </p>
                  )}
                  <p className="text-[10px] opacity-60 mt-1 flex items-center gap-1">
                    <ExternalLink className="w-3 h-3" />
                    <span className="truncate">{message.linkPreview.domain || message.linkPreview.host || message.linkPreview.url}</span>
                  </p>
                </div>
              </button>
            )}
          </>
        )}

        {/* Footer line: Pinned, Starred, Edited, Time, 4-state Ticks (Points 17, 26, 32, 33, 52, 57) */}
        <div className="flex items-center justify-end gap-1 mt-0.5 select-none">
          {message.pinnedAt && !isDeleted && (
            <Pin className="w-3 h-3 opacity-70" title="Pinned message" aria-label="Pinned" />
          )}
          {message.starred && !isDeleted && (
            <Star className="w-3 h-3 fill-amber-400 text-amber-400" title="Starred message" aria-label="Starred" />
          )}
          {message.editedAt && !isDeleted && (
            <span className="text-[10px] italic opacity-70 mr-0.5">edited</span>
          )}
          <span className="text-[10.5px] opacity-70 tabular-nums">
            {formatMessageTime(message.timestamp)}
          </span>
          {renderTicks()}
        </div>

        {/* Failed State bar (Point 53) */}
        {isFailed && (
          <div className="mt-1.5 pt-1.5 border-t border-rose-500/30 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-rose-600 dark:text-rose-300 font-semibold flex items-center gap-1 truncate">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {message.errorMessage || 'Not sent'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRetryFailed?.(message);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600 text-white font-bold hover:bg-rose-700"
              >
                <RotateCcw className="w-3 h-3" /> Retry
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteFailed?.(message);
                }}
                aria-label="Delete failed message"
                className="p-1 rounded-md text-rose-600 dark:text-rose-300 hover:bg-rose-500/15"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Reaction Chips hanging off bottom of bubble (Points 24, 25) */}
        {reactionEntries.length > 0 && !isDeleted && (
          <div
            className={`absolute -bottom-3.5 ${isMine ? 'right-2 justify-end' : 'left-2 justify-start'} flex flex-wrap items-center gap-1 max-w-[min(78vw,320px)] z-10`}
          >
            {reactionEntries.map(([emoji, users]) => {
              const iReacted = users.some((u) => u.userId === currentUserId);
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleReaction?.(message.id, emoji);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenReactionDetails?.(message);
                  }}
                  onTouchStart={() => {
                    clearTimeout(chipPressTimerRef.current);
                    chipPressTimerRef.current = setTimeout(() => {
                      triggerHaptic(12);
                      onOpenReactionDetails?.(message);
                    }, 420);
                  }}
                  onTouchEnd={() => clearTimeout(chipPressTimerRef.current)}
                  title="Tap to toggle · Right-click or hold to see who reacted"
                  aria-label={`${emoji} ${users.length} reaction${users.length > 1 ? 's' : ''}`}
                  className={`px-1.5 py-0.5 rounded-full text-xs font-semibold shadow-sm border flex items-center gap-0.5 transition-transform active:scale-95 ${
                    iReacted
                      ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-400 text-emerald-800 dark:text-emerald-200'
                      : 'bg-white dark:bg-[#233138] border-slate-200 dark:border-[#374248] text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span>{emoji}</span>
                  {users.length > 1 && <span className="text-[10.5px] tabular-nums">{users.length}</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
