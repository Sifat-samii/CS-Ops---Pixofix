"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Crop, Edit2, ImagePlus, Mail, MapPin, Pencil, Phone, Shield, Trash2, Upload, X } from "lucide-react";

import { removeProfilePictureAction, uploadProfilePictureAction } from "../(protected)/profile/actions";
import { requestOwnProfileEditAction, updateOwnProfileAction } from "../(protected)/profile/edit-actions";
import {
  updateTeamProfileAction,
  type TeamActionState,
} from "../(protected)/team/actions";
import { PendingButton } from "./pending-button";
import { PageHeader } from "./page-header";
import { StatusPill } from "./team-status";
import { splitPersonName } from "../../lib/team/domain/contact";
import { getSquareCrop, getSquareCropPreview } from "../../lib/profile/domain/square-crop";
import type { TeamMemberRecord } from "../../lib/team/server/team-service";
import {
  displayContact,
  displayJoiningDate,
  displayRole,
  displayUnavailableMetric,
  permissionsForRole,
} from "../../lib/team/server/presenters";
import { PresenceAvatar, PresenceBadge } from "./presence-mark";

import { announceUserAvatarUpdate, UserAvatar } from "./user-avatar";
const initialState: TeamActionState = {};

const fieldClass =
  "ui-field w-full px-3 py-2 text-sm disabled:cursor-wait disabled:opacity-55";

export function TeamProfileView({
  canManage = true,
  canManageAvatar = false,
  embedded = false,
  ownEditStatus,
  member,
  ticketsResolved,
}: {
  canManage?: boolean;
  canManageAvatar?: boolean;
  embedded?: boolean;
  ownEditStatus?: "PENDING" | "APPROVED" | "REJECTED" | null;
  member: TeamMemberRecord;
  ticketsResolved: number;
}) {
  const [editing, setEditing] = useState(false);
  const names = splitPersonName(member.name);
  const canEditOwn = !canManage && member.role === "CS_EXECUTIVE" && ownEditStatus === "APPROVED";
  return (
    <section className="flex min-h-0 flex-1 flex-col">
      {embedded ? null : (
        <PageHeader
          actions={
            canManage ? (
              <div className="flex flex-wrap gap-2">
                <Link className="ui-btn px-3 py-2" href="/team/profile">Back to list</Link>
                {editing ? null : (
                  <button className="ui-btn ui-btn-primary px-3 py-2" onClick={() => setEditing(true)} type="button">
                    <Edit2 aria-hidden size={13} />
                    Edit Profile
                  </button>
                )}
              </div>
            ) : ownEditStatus !== undefined && member.role === "CS_EXECUTIVE" ? (
              <ExecutiveEditAccess approved={ownEditStatus === "APPROVED"} pending={ownEditStatus === "PENDING"} onEdit={() => setEditing(true)} />
            ) : undefined
          }
          kicker={canManage ? "Team" : member.role === "ADMIN" ? "Administration" : "My work"}
          subtitle={canManage ? "Personal information. Missing values can be filled in later." : "Your employee profile and support performance."}
          title="Profile"
        />
      )}

      <div className="grid min-h-0 flex-1 items-stretch gap-5 xl:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="flex h-full min-h-0 self-stretch flex-col gap-3 [&>div:last-child]:flex-1">
          <div className="ui-panel relative p-5 text-center">
            <div className="relative mx-auto mb-3 w-fit">
            <PresenceAvatar pipSize="lg" userId={member.id}>
              <UserAvatar className="h-20 w-20 rounded-full border-4 border-surface text-2xl shadow-[0_0_0_1px_rgb(59_130_246_/_0.24)]" key={member.avatarKey} name={member.name} priority size={80} userId={member.id} version={member.updatedAt.getTime()} />
            </PresenceAvatar>
            </div>
            {canManageAvatar ? <ProfilePictureControls hasPicture={member.avatarKey != null} name={member.name} userId={member.id} /> : null}
            <h2 className="text-lg font-bold">{member.name}</h2>
            <p className="mt-1 text-sm text-muted">{member.designation}</p>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <StatusPill status={member.accountStatus} />
              <PresenceBadge userId={member.id} />
            </div>
          </div>

          <div className="ui-panel p-4">
            <h2 className="mb-3 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
              Contact
            </h2>
            <ContactRow icon={Mail} value={displayContact(member.email)} />
            <ContactRow icon={Phone} value={displayContact(member.phone)} />
            <ContactRow icon={MapPin} value={displayContact(member.location)} />

          </div>

          {member.role === "ADMIN" ? (
            <div className="ui-panel p-4">
              <h2 className="mb-3 text-xs font-semibold tracking-[0.12em] text-muted uppercase">
                Permissions
              </h2>
              <ul className="space-y-2">
                {permissionsForRole(member.role).map((permission) => (
                  <li className="flex items-center gap-2 text-sm" key={permission}>
                    <Shield aria-hidden className="text-accent" size={12} />
                    {permission}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-4 [&>div:last-child]:flex-1">
          <div className="ui-panel p-6">
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">Personal Information</h2>
              {embedded && canManage && !editing ? (
                <button
                  className="ui-btn ui-btn-primary shrink-0 px-3 py-2"
                  onClick={() => setEditing(true)}
                  type="button"
                >
                  <Edit2 aria-hidden size={13} />
                  Edit Profile
                </button>
              ) : null}
            </div>
            {editing && (canManage || canEditOwn) ? (
              <ProfileForm member={member} ownEdit={canEditOwn} onCancel={() => setEditing(false)} />
            ) : (
              <dl className="grid gap-x-5 gap-y-3 sm:grid-cols-2">
                <Field label="First Name" value={names.firstName} />
                <Field label="Last Name" value={names.lastName} />
                <Field label="Employee ID" mono value={member.employeeId} />
                <Field label="Designation" value={member.designation} />
                <Field label="Department" value={displayContact(member.department)} />
                <Field label="Role" value={displayRole(member.role)} />
                <Field label="Birthdate" value={displayJoiningDate(member.birthDate)} />
                <Field label="Gender" value={member.gender ? member.gender.replaceAll("_", " ") : "Not set"} />
                <Field label="NID" value={displayContact(member.nationalId)} />
                <Field label="Emergency contact" value={displayContact(member.emergencyContact)} />
                <Field label="Joining date" value={displayJoiningDate(member.joiningDate)} />
              </dl>
            )}
          </div>

          <div className="ui-panel p-6">
            <h2 className="mb-5 text-sm font-semibold">Performance Summary</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Tickets Resolved"
                value={String(ticketsResolved)}
              />
              <StatCard label="Avg Handle Time" value={displayUnavailableMetric()} />
              <StatCard label="CSAT Score" value={displayUnavailableMetric()} />
              <StatCard label="SLA Compliance" value={displayUnavailableMetric()} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const CROP_FRAME_SIZE = 240;
const CROP_OUTPUT_SIZE = 512;
const PROFILE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type SelectedProfileImage = {
  file: File;
  height: number;
  source: string;
  width: number;
};

function ProfilePictureControls({ hasPicture, name, userId }: { hasPicture: boolean; name: string; userId: string }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [image, setImage] = useState<SelectedProfileImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [positionX, setPositionX] = useState(50);
  const [positionY, setPositionY] = useState(50);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const drag = useRef<{ pointerId: number; positionX: number; positionY: number; x: number; y: number } | null>(null);

  useEffect(() => () => {
    if (image) URL.revokeObjectURL(image.source);
  }, [image]);

  useEffect(() => {
    if (!editing) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) setEditing(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [editing, pending]);

  function resetSelection(): void {
    setImage(null);
    setZoom(1);
    setPositionX(50);
    setPositionY(50);
    setError("");
    if (fileInput.current) fileInput.current.value = "";
  }

  function closeEditor(): void {
    setEditing(false);
    resetSelection();
  }

  function chooseFile(file: File | undefined): void {
    setError("");
    if (!file) return;
    if (!PROFILE_IMAGE_TYPES.has(file.type)) {
      setError("Choose a PNG, JPEG, or WebP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Profile pictures must be 2 MB or smaller.");
      return;
    }

    const source = URL.createObjectURL(file);
    const preview = new window.Image();
    preview.onload = () => {
      setImage({ file, height: preview.naturalHeight, source, width: preview.naturalWidth });
      setZoom(1);
      setPositionX(50);
      setPositionY(50);
    };
    preview.onerror = () => {
      URL.revokeObjectURL(source);
      setError("This image could not be opened. Please choose another file.");
    };
    preview.src = source;
  }

  function savePicture(): void {
    if (!image) {
      setError("Choose a photo before saving.");
      return;
    }
    setError("");
    startTransition(async () => {
      try {
        const cropped = await createSquareProfileFile(image.file, zoom, positionX, positionY);
        const formData = new FormData();
        formData.set("picture", cropped);
        const result = await uploadProfilePictureAction({}, formData);
        if (result.error) {
          setError(result.error);
          return;
        }
        announceUserAvatarUpdate(userId);
        closeEditor();
        router.refresh();
      } catch {
        setError("The photo could not be prepared. Please try another image.");
      }
    });
  }

  function removePicture(): void {
    setError("");
    startTransition(async () => {
      try {
        await removeProfilePictureAction(new FormData());
        announceUserAvatarUpdate(userId);
        closeEditor();
        router.refresh();
      } catch {
        setError("The photo could not be removed. Please try again.");
      }
    });
  }

  const previewStyle = image
    ? getSquareCropPreview(image.width, image.height, CROP_FRAME_SIZE, zoom, positionX, positionY)
    : null;

  function startCropDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (!image) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, positionX, positionY, x: event.clientX, y: event.clientY };
  }

  function moveCrop(event: React.PointerEvent<HTMLDivElement>): void {
    if (!image || !drag.current || drag.current.pointerId !== event.pointerId) return;
    const style = getSquareCropPreview(image.width, image.height, CROP_FRAME_SIZE, zoom, drag.current.positionX, drag.current.positionY);
    const overflowX = style.width - CROP_FRAME_SIZE;
    const overflowY = style.height - CROP_FRAME_SIZE;
    if (overflowX > 0) setPositionX(Math.min(100, Math.max(0, drag.current.positionX - ((event.clientX - drag.current.x) / overflowX) * 100)));
    if (overflowY > 0) setPositionY(Math.min(100, Math.max(0, drag.current.positionY - ((event.clientY - drag.current.y) / overflowY) * 100)));
  }

  function endCropDrag(event: React.PointerEvent<HTMLDivElement>): void {
    if (drag.current?.pointerId !== event.pointerId) return;
    drag.current = null;
    event.currentTarget.releasePointerCapture(event.pointerId);
  }

  return (
    <>
      <button
        aria-label="Edit profile photo"
        className="ui-icon-btn absolute top-4 right-4 z-10 h-9 w-9 border border-border bg-elevated text-accent shadow-sm hover:border-accent/40 hover:bg-accent/12"
        onClick={() => setEditing(true)}
        title="Edit profile photo"
        type="button"
      >
        <Pencil aria-hidden size={14} />
      </button>

      {editing ? (
        <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/55 p-4 backdrop-blur-[2px]" onMouseDown={(event) => { if (event.currentTarget === event.target && !pending) closeEditor(); }}>
          <div aria-describedby="profile-photo-help" aria-labelledby="profile-photo-title" aria-modal="true" className="ui-panel w-full max-w-[620px] overflow-hidden text-left shadow-2xl" role="dialog">
            <div className="flex items-start gap-3 border-b border-border px-5 py-4 sm:px-6">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent/12 text-accent"><Crop aria-hidden size={18} /></span>
              <div className="min-w-0 flex-1">
                <h2 className="font-semibold" id="profile-photo-title">Edit profile photo</h2>
                <p className="mt-0.5 text-xs text-muted" id="profile-photo-help">Crop a clear square photo. PNG, JPEG, or WebP up to 2 MB.</p>
              </div>
              <button aria-label="Close photo editor" className="ui-icon-btn h-9 w-9 shrink-0 text-muted hover:bg-hover-fill hover:text-text-primary" disabled={pending} onClick={closeEditor} type="button"><X aria-hidden size={17} /></button>
            </div>

            <div className="grid gap-6 p-5 sm:grid-cols-[260px_minmax(0,1fr)] sm:p-6">
              <div>
                <div className={`relative mx-auto h-[240px] w-[240px] overflow-hidden rounded-2xl border border-border bg-surface shadow-inner ${image ? "cursor-grab touch-none active:cursor-grabbing" : ""}`} onPointerCancel={endCropDrag} onPointerDown={startCropDrag} onPointerMove={moveCrop} onPointerUp={endCropDrag}>
                  {image && previewStyle ? (
                    <Image alt={`Square crop preview for ${name}`} height={image.height} src={image.source} style={{ height: previewStyle.height, left: previewStyle.left, maxWidth: "none", position: "absolute", top: previewStyle.top, width: previewStyle.width }} unoptimized width={image.width} />
                  ) : (
                    <button className="grid h-full w-full place-items-center border-2 border-dashed border-accent/25 bg-accent/[0.035] text-center transition hover:border-accent/45 hover:bg-accent/[0.06]" onClick={() => fileInput.current?.click()} type="button">
                      <span className="px-6"><span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-accent/12 text-accent"><ImagePlus aria-hidden size={21} /></span><span className="mt-3 block text-sm font-semibold">Choose a photo</span><span className="mt-1 block text-xs leading-5 text-muted">Use a well-lit, front-facing image</span></span>
                    </button>
                  )}
                  {image ? <div aria-hidden className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-40">{Array.from({ length: 9 }, (_, index) => <span className="border-[0.5px] border-white/55" key={index} />)}</div> : null}
                </div>
                <p className="mt-2 text-center text-[11px] text-muted">Drag to position - saved at 512 x 512 px</p>
              </div>

              <div className="flex min-w-0 flex-col">
                <input accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => chooseFile(event.target.files?.[0])} ref={fileInput} type="file" />
                <button className="ui-btn w-full justify-center px-3 py-2" onClick={() => fileInput.current?.click()} type="button"><Upload aria-hidden size={14} />{image || hasPicture ? "Choose another photo" : "Choose photo"}</button>

                <div className={`mt-5 space-y-4 ${image ? "" : "pointer-events-none opacity-40"}`}>
                  <CropControl label="Zoom" max={3} min={1} onChange={setZoom} step={0.01} value={zoom} />
                  <CropControl label="Horizontal position" max={100} min={0} onChange={setPositionX} step={1} value={positionX} />
                  <CropControl label="Vertical position" max={100} min={0} onChange={setPositionY} step={1} value={positionY} />
                </div>

                {hasPicture ? <button className="mt-5 inline-flex items-center gap-1.5 self-start text-xs text-muted transition hover:text-danger disabled:opacity-50" disabled={pending} onClick={removePicture} type="button"><Trash2 aria-hidden size={13} />Remove current photo</button> : null}
                <p aria-live="polite" className="mt-3 min-h-5 text-xs leading-5 text-danger">{error}</p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border bg-white/[0.02] px-5 py-4 sm:px-6">
              <button className="ui-btn px-4 py-2" disabled={pending} onClick={closeEditor} type="button">Cancel</button>
              <button className="ui-btn ui-btn-primary px-4 py-2" disabled={!image || pending} onClick={savePicture} type="button">{pending ? "Saving..." : "Save photo"}</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function CropControl({ label, max, min, onChange, step, value }: { label: string; max: number; min: number; onChange: (value: number) => void; step: number; value: number }) {
  return (
    <label className="block">
      <span className="mb-2 flex items-center justify-between text-xs font-medium"><span>{label}</span><span className="font-mono text-[11px] text-muted">{label === "Zoom" ? `${value.toFixed(2)}x` : `${Math.round(value)}%`}</span></span>
      <input aria-label={label} className="w-full accent-[var(--accent)]" max={max} min={min} onChange={(event) => onChange(Number(event.target.value))} step={step} type="range" value={value} />
    </label>
  );
}

async function createSquareProfileFile(file: File, zoom: number, positionX: number, positionY: number): Promise<File> {
  const bitmap = await createImageBitmap(file);
  try {
    const crop = getSquareCrop(bitmap.width, bitmap.height, zoom, positionX, positionY);
    const canvas = document.createElement("canvas");
    canvas.width = CROP_OUTPUT_SIZE;
    canvas.height = CROP_OUTPUT_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas is unavailable.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, crop.x, crop.y, crop.size, crop.size, 0, 0, CROP_OUTPUT_SIZE, CROP_OUTPUT_SIZE);
    const outputType = PROFILE_IMAGE_TYPES.has(file.type) ? file.type : "image/jpeg";
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Image export failed.")), outputType, 0.9));
    const extension = outputType === "image/png" ? "png" : outputType === "image/webp" ? "webp" : "jpg";
    return new File([blob], `profile-photo.${extension}`, { type: outputType });
  } finally {
    bitmap.close();
  }
}

function ProfileForm({
  member,
  onCancel,
  ownEdit = false,
}: {
  member: TeamMemberRecord;
  onCancel: () => void;
  ownEdit?: boolean;
}) {
  const names = splitPersonName(member.name);
  const [state, action] = useActionState(
    async (previous: TeamActionState, formData: FormData) => {
      const result = await (ownEdit ? updateOwnProfileAction(previous, formData) : updateTeamProfileAction(previous, formData));
      if (!result.error) {
        onCancel();
      }

      return result;
    },
    initialState,
  );

  return (
    <form action={action} className="space-y-4">
      {ownEdit ? null : <input name="employeeId" type="hidden" value={member.employeeId} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <LabeledInput
          defaultValue={names.firstName}
          label="First Name"
          name="firstName"
          required
        />
        <LabeledInput
          defaultValue={names.lastName}
          label="Last Name"
          name="lastName"
        />
        {ownEdit ? null : <LabeledInput defaultValue={member.designation} label="Designation" name="designation" required />}
        <LabeledInput defaultValue={member.location ?? ""} label="Address" name="location" />
        {ownEdit ? null : <LabeledInput defaultValue={member.joiningDate?.toISOString().slice(0, 10) ?? ""} label="Joining date" name="joiningDate" type="date" />}
        <LabeledInput defaultValue={member.birthDate?.toISOString().slice(0, 10) ?? ""} label="Birthdate" name="birthDate" type="date" />
        <LabeledInput defaultValue={member.nationalId ?? ""} label="NID" name="nationalId" />
        <LabeledInput defaultValue={member.emergencyContact ?? ""} label="Emergency contact" name="emergencyContact" />
        <LabeledSelect defaultValue={member.gender ?? ""} label="Gender" name="gender" />
        <LabeledInput
          defaultValue={member.email ?? ""}
          label="Email"
          name="email"
          type="email"
        />
        <LabeledInput
          defaultValue={member.phone ?? ""}
          label="Phone"
          name="phone"
        />
      </div>
      <p className="text-xs text-muted">
        {ownEdit ? "Employee ID, department, role, and designation are managed by an Admin." : "Employee ID and role are changed in User Management."}
      </p>
      <div className="flex flex-wrap gap-2">
        <PendingButton pendingLabel="Saving…">Save</PendingButton>
        <button
          className="rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-55"
          onClick={onCancel}
          type="button"
        >
          Cancel
        </button>
      </div>
      <p aria-live="polite" className="text-sm text-danger">
        {state.error ?? ""}
      </p>
    </form>
  );
}

function ExecutiveEditAccess({ approved, pending, onEdit }: { approved: boolean; pending: boolean; onEdit: () => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [requesting, startTransition] = useTransition();
  if (approved) return <button className="ui-btn ui-btn-primary px-3 py-2" onClick={onEdit} type="button"><Edit2 aria-hidden size={13} />Edit Profile</button>;
  if (pending) return <button className="ui-btn px-3 py-2" disabled type="button">Edit request pending</button>;
  return <><button className="ui-btn ui-btn-primary px-3 py-2" onClick={() => setOpen(true)} type="button"><Edit2 aria-hidden size={13} />Edit Profile</button>{open ? <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/55 p-4" role="presentation"><div aria-modal="true" className="ui-panel w-full max-w-md p-6 shadow-2xl" role="dialog"><h2 className="text-lg font-semibold">Request profile edit</h2><p className="mt-2 text-sm text-muted">An Admin must approve this request before you can edit your email, phone, address, birthdate, NID, emergency contact, or gender.</p><p className="mt-3 text-sm text-danger">{error}</p><div className="mt-5 flex justify-end gap-2"><button className="ui-btn px-3 py-2" disabled={requesting} onClick={() => setOpen(false)} type="button">Cancel</button><button className="ui-btn ui-btn-primary px-3 py-2" disabled={requesting} onClick={() => startTransition(async () => { const result = await requestOwnProfileEditAction(); if (result.error) setError(result.error); else setOpen(false); })} type="button">{requesting ? "Requesting…" : "Request edit"}</button></div></div></div> : null}</>;
}

function LabeledSelect({ defaultValue, label, name }: { defaultValue: string; label: string; name: string }) {
  const id = `profile-${name}`;
  return <div><label className="mb-2 block text-sm font-medium" htmlFor={id}>{label}</label><select className={fieldClass} defaultValue={defaultValue} id={id} name={name}><option value="">Not set</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="NON_BINARY">Non-binary</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option></select></div>;
}
function LabeledInput({
  defaultValue,
  label,
  name,
  required,
  type = "text",
}: {
  defaultValue: string;
  label: string;
  name: string;
  required?: boolean;
  type?: string;
}) {
  const id = `profile-${name}`;
  return (
    <div>
      <label className="mb-2 block text-sm font-medium" htmlFor={id}>
        {label}
      </label>
      <input
        className={fieldClass}
        defaultValue={defaultValue}
        id={id}
        name={name}
        required={required}
        type={type}
      />
    </div>
  );
}

function Field({
  label,
  mono,
  value,
}: {
  label: string;
  mono?: boolean;
  value: string;
}) {
  return (
    <div>
      <dt className="text-xs tracking-[0.12em] text-muted uppercase">
        {label}
      </dt>
      <dd
        className={`mt-0.5 min-h-5 text-sm ${mono ? "font-mono" : ""} ${value === "Not set" ? "text-muted" : ""}`}
      >
        {value}
      </dd>
    </div>
  );
}

function ContactRow({
  icon: Icon,
  value,
}: {
  icon: typeof Mail;
  value: string;
}) {
  return (
    <div className="mb-3 flex items-center gap-2.5 text-sm last:mb-0">
      <Icon aria-hidden className="shrink-0 text-muted/70" size={14} />
      <span className={`min-h-5 min-w-0 truncate ${value === "Not set" ? "text-muted" : ""}`}>{value}</span>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.035] p-4">
      <p className={`min-h-7 ${value === "Not available yet" ? "text-sm font-medium text-muted" : "text-xl font-bold"}`}>{value}</p>
      <p className="mt-1 text-xs text-muted">{label}</p>
    </div>
  );
}
