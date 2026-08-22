export type MentionMember = {
  id: string;
  name: string;
  employeeId: string;
};

export type MentionOption = {
  id: string;
  name: string;
  subtitle: string;
  insert: string;
  kind: "all" | "user";
};

export function mentionSlug(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_]+/g, "-");
}

function firstWord(name: string): string {
  return name.trim().split(/[\s_]+/)[0]?.toLowerCase() ?? "";
}

export function detectActiveMention(
  text: string,
  cursor: number,
): { atIndex: number; query: string } | null {
  const before = text.slice(0, cursor);
  const atIndex = before.lastIndexOf("@");
  if (atIndex === -1) {
    return null;
  }
  if (atIndex > 0 && !/\s/u.test(before[atIndex - 1] ?? "")) {
    return null;
  }
  const query = before.slice(atIndex + 1);
  if (/[\s\n]/u.test(query)) {
    return null;
  }
  return { atIndex, query };
}

function mentionInsertToken(
  person: MentionMember,
  members: MentionMember[],
): string {
  const first = firstWord(person.name);
  const firstMatches = members.filter(
    (member) => firstWord(member.name) === first,
  );
  if (firstMatches.length === 1) {
    return `@${person.name.trim().split(/[\s_]+/)[0] ?? person.name}`;
  }
  return `@${mentionSlug(person.name)}`;
}

function matchesMentionQuery(person: MentionMember, query: string): boolean {
  if (query.length === 0) {
    return true;
  }
  const q = query.toLowerCase();
  const name = person.name.toLowerCase();
  const slug = mentionSlug(person.name);
  const first = firstWord(person.name);
  return (
    name.includes(q) ||
    person.employeeId.toLowerCase().includes(q) ||
    slug.startsWith(q) ||
    first.startsWith(q) ||
    name
      .split(/[\s_]+/)
      .some((part) => part.toLowerCase().startsWith(q))
  );
}

export function buildMentionOptions(input: {
  members: MentionMember[];
  query: string;
  allowAll: boolean;
}): MentionOption[] {
  const query = input.query.toLowerCase();
  const options: MentionOption[] = [];

  if (input.allowAll && (query.length === 0 || "all".startsWith(query))) {
    options.push({
      id: "all",
      name: "all",
      subtitle: "Notify everyone in this channel",
      insert: "@all",
      kind: "all",
    });
  }

  const people = input.members
    .filter((person) => matchesMentionQuery(person, query))
    .sort((left, right) => left.name.localeCompare(right.name));

  for (const person of people) {
    options.push({
      id: person.id,
      name: person.name,
      subtitle: person.employeeId,
      insert: mentionInsertToken(person, input.members),
      kind: "user",
    });
  }

  return options;
}

export function replaceActiveMention(
  text: string,
  cursor: number,
  insert: string,
): { value: string; cursor: number } {
  const active = detectActiveMention(text, cursor);
  if (!active) {
    return { value: text, cursor };
  }
  const value = `${text.slice(0, active.atIndex)}${insert} ${text.slice(cursor)}`;
  const nextCursor = active.atIndex + insert.length + 1;
  return { value, cursor: nextCursor };
}
