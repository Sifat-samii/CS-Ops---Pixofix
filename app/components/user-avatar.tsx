"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import { profilePictureUrl } from "../../lib/profile/domain/avatar-url";
import { avatarColor, personInitials } from "../../lib/team/server/presenters";

const USER_AVATAR_UPDATED_EVENT = "user-avatar-updated";

type UserAvatarUpdatedDetail = {
  userId: string;
  version: number;
};

export function announceUserAvatarUpdate(userId: string): void {
  window.dispatchEvent(new CustomEvent<UserAvatarUpdatedDetail>(USER_AVATAR_UPDATED_EVENT, {
    detail: { userId, version: Date.now() },
  }));
}

export function UserAvatar({
  className = "h-8 w-8 rounded-full text-[11px]",
  name,
  priority = false,
  size = 32,
  userId,
  version,
}: {
  className?: string;
  name: string;
  priority?: boolean;
  size?: number;
  userId: string;
  version?: number;
}) {
  const [liveVersion, setLiveVersion] = useState<number | null>(null);
  const effectiveVersion = liveVersion ?? version;
  const source = profilePictureUrl(userId, effectiveVersion);
  const [failedSource, setFailedSource] = useState<string | null>(null);

  useEffect(() => {
    function refreshAvatar(event: Event): void {
      const detail = (event as CustomEvent<UserAvatarUpdatedDetail>).detail;
      if (detail.userId === userId) setLiveVersion(detail.version);
    }
    window.addEventListener(USER_AVATAR_UPDATED_EVENT, refreshAvatar);
    return () => window.removeEventListener(USER_AVATAR_UPDATED_EVENT, refreshAvatar);
  }, [userId]);

  return (
    <span
      aria-hidden
      className={`relative grid shrink-0 place-items-center overflow-hidden font-semibold text-white ${className}`}
      style={{ background: avatarColor(name) }}
    >
      {personInitials(name)}
      {source && failedSource !== source ? (
        <Image
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          height={size}
          onError={() => setFailedSource(source)}
          priority={priority}
          src={source}
          unoptimized
          width={size}
        />
      ) : null}
    </span>
  );
}
