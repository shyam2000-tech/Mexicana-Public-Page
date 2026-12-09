import { Link } from 'react-router-dom';
import type { Member } from '../../types';
import { getInitials } from '../../utils/media';
import { MediaContainer } from '../ui/MediaContainer';

interface MemberCardProps {
  member: Member;
}

export function MemberCard({ member }: MemberCardProps) {
  const initials = getInitials(member.fullName);

  return (
    <article className="group flex flex-col">
      <Link
        to={`/members/${member.slug}`}
        className="flex flex-col gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-[#E64C36]"
      >
        <div className="relative overflow-hidden rounded-md border border-[#292929]/80 bg-[#181818]">
          {member.avatar ? (
            <MediaContainer
              src={member.avatar.secureUrl}
              alt={`${member.fullName} (${member.nickname})`}
              aspectClass="aspect-[3/4]"
              width={600}
              focalPoint={member.avatar.focalPoint ?? 'center 25%'}
              hoverZoom
            />
          ) : (
            <div
              className={`relative aspect-[3/4] w-full overflow-hidden bg-gradient-to-b ${member.placeholderTone} transition-transform duration-500 ease-out group-hover:scale-[1.03]`}
              role="img"
              aria-label={`Placeholder editorial portrait for ${member.fullName}`}
            >
              {/* Subtle analog contact-sheet corner framing */}
              <div className="absolute inset-3 border border-[#F5F3EC]/[0.06]" aria-hidden="true" />

              {/* Member index number */}
              <span className="absolute top-3 left-3 font-mono text-[10px] tracking-wider text-[#A3A3A3]/75 tabular-nums">
                {member.placeholderNumber}
              </span>

              {/* Minimal editorial silhouette & monogram */}
              <svg
                viewBox="0 0 180 240"
                className="h-full w-full"
                aria-hidden="true"
              >
                <defs>
                  <radialGradient id={`glow-${member.id}`} cx="50%" cy="38%" r="55%">
                    <stop offset="0%" stopColor="#F5F3EC" stopOpacity="0.09" />
                    <stop offset="100%" stopColor="#101010" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="180" height="240" fill={`url(#glow-${member.id})`} />
                <circle
                  cx="90"
                  cy="92"
                  r="30"
                  fill="#F5F3EC"
                  fillOpacity="0.07"
                />
                <path
                  d="M36 220 C38 164 62 142 90 142 C118 142 142 164 144 220"
                  fill="#F5F3EC"
                  fillOpacity="0.06"
                />
              </svg>

              {/* Monogram focal anchor */}
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="font-display text-2xl font-bold tracking-tight text-[#F5F3EC]/80 transition-colors duration-200 group-hover:text-[#F5F3EC] sm:text-3xl">
                  {initials}
                </span>
              </div>

              {/* Quiet placeholder marker */}
              <span className="absolute right-3 bottom-2.5 font-mono text-[9px] tracking-wide text-[#737373]">
                Portrait soon
              </span>
            </div>
          )}
        </div>

        <div className="space-y-0.5 px-0.5">
          <h3 className="truncate font-display text-sm font-semibold text-[#F5F3EC] transition-colors duration-150 group-hover:text-[#E64C36]">
            {member.fullName}
          </h3>
          {member.nickname ? (
            <p className="truncate text-xs text-[#A3A3A3]">{member.nickname}</p>
          ) : null}
        </div>
      </Link>
    </article>
  );
}
