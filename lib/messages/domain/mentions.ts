const MENTION_TOKEN = /(^|\s)@([a-zA-Z0-9._-]+)/g;

export function parseMentions(input: {
  body: string;
  members: Array<{ id: string; name: string; employeeId: string }>;
  allowAll: boolean;
}): { mentionAll: boolean; userIds: string[] } {
  const userIds: string[] = [];
  const seen = new Set<string>();
  let mentionAll = false;

  for (const match of input.body.matchAll(MENTION_TOKEN)) {
    const token = match[2];
    if (token.toLowerCase() === "all") {
      if (input.allowAll) {
        mentionAll = true;
      }
      continue;
    }

    const byEmployeeId = input.members.filter((member) => member.employeeId === token);
    if (byEmployeeId.length === 1) {
      pushUnique(userIds, seen, byEmployeeId[0].id);
      continue;
    }

    const needle = token.toLowerCase();
    const byName = input.members.filter(
      (member) => member.name.toLowerCase() === needle,
    );
    if (byName.length === 1) {
      pushUnique(userIds, seen, byName[0].id);
    }
  }

  return { mentionAll, userIds };
}

function pushUnique(userIds: string[], seen: Set<string>, userId: string) {
  if (seen.has(userId)) {
    return;
  }
  seen.add(userId);
  userIds.push(userId);
}
