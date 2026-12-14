"use server";

import { revalidatePath } from "next/cache";

import {
  addAction,
  addNote,
  createMeeting,
  deleteAction,
  deleteMeeting,
  deleteNote,
  getAction,
  getMeeting,
  getNote,
  listMeetings,
  searchMeetings,
  setActionStatus,
  updateMeeting,
  updateNote,
} from "@/lib/store";
import type {
  ActionItem,
  ActionStatus,
  Meeting,
  MeetingDetail,
  MeetingSummary,
  NewMeetingInput,
  Note,
  NoteKind,
  SearchResult,
} from "@/types";

function refresh(meetingId?: string): void {
  revalidatePath("/");
  if (meetingId) {
    revalidatePath(`/meetings/${meetingId}`);
  }
}

export async function createMeetingAction(input: NewMeetingInput): Promise<Meeting> {
  const meeting = await createMeeting(input);
  refresh(meeting.id);
  return meeting;
}

export async function listMeetingsAction(): Promise<MeetingSummary[]> {
  return listMeetings();
}

export async function getMeetingAction(id: string): Promise<MeetingDetail | null> {
  return getMeeting(id);
}

export async function updateMeetingAction(
  id: string,
  patch: Partial<Pick<Meeting, "title" | "date" | "participants">>,
): Promise<Meeting> {
  const meeting = await updateMeeting(id, patch);
  refresh(meeting.id);
  return meeting;
}

export async function deleteMeetingAction(id: string): Promise<void> {
  await deleteMeeting(id);
  refresh(id);
}

export async function addNoteAction(
  meetingId: string,
  input: { text: string; kind: NoteKind; atSeconds?: number | null; owner?: string | null },
): Promise<Note> {
  const note = await addNote(meetingId, input);
  refresh(meetingId);
  return note;
}

export async function updateNoteAction(
  id: string,
  patch: { text?: string; kind?: NoteKind },
): Promise<Note> {
  const note = await updateNote(id, patch);
  refresh(note.meetingId);
  return note;
}

export async function deleteNoteAction(id: string): Promise<void> {
  const note = await getNote(id);
  await deleteNote(id);
  refresh(note?.meetingId);
}

export async function addActionAction(
  meetingId: string,
  input: { text: string; owner?: string | null; noteId?: string | null },
): Promise<ActionItem> {
  const action = await addAction(meetingId, input);
  refresh(meetingId);
  return action;
}

export async function setActionStatusAction(
  id: string,
  status: ActionStatus,
): Promise<ActionItem> {
  const action = await setActionStatus(id, status);
  refresh(action.meetingId);
  return action;
}

export async function deleteActionAction(id: string): Promise<void> {
  const action = await getAction(id);
  await deleteAction(id);
  refresh(action?.meetingId);
}

export async function searchMeetingsAction(query: string): Promise<SearchResult[]> {
  return searchMeetings(query);
}
