export type AiImportStep = {
  title: string;
  description: string;
  actionItem: string;
};

export type AiImportScenario = {
  name: string;
  steps: AiImportStep[];
};

export type AiImportProcedure = {
  title: string;
  clientName: string;
  category: string;
  description: string;
  scenarios: AiImportScenario[];
};

export function parseAiImport(raw: string): AiImportProcedure {
  const source = raw.replaceAll("\r\n", "\n").trim();
  if (!source) throw new Error("Paste SOP import text.");
  const scenarioStart = source.search(/^SCENARIO:\s*/m);
  if (scenarioStart < 0) throw new Error("Add at least one SCENARIO section.");

  const metadata = source.slice(0, scenarioStart);
  const scenarios = parseScenarios(source.slice(scenarioStart));
  return {
    title: requiredField(metadata, "Task Title"),
    clientName: field(metadata, "Client Name"),
    category: field(metadata, "Category"),
    description: requiredField(metadata, "Task Description"),
    scenarios,
  };
}

function parseScenarios(source: string): AiImportScenario[] {
  const matches = [...source.matchAll(/^SCENARIO:\s*(.+)\s*$/gm)];
  return matches.map((match, index) => {
    const name = match[1]?.trim() ?? "";
    if (!name) throw new Error("Every SCENARIO needs a name.");
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? source.length;
    const body = source.slice(start, end);
    const steps = parseSteps(body, name);
    if (steps.length === 0) {
      throw new Error(`Scenario ${name} needs at least one STEP.`);
    }
    return { name, steps };
  });
}

function parseSteps(source: string, scenarioName: string): AiImportStep[] {
  const matches = [...source.matchAll(/^STEP\s+\d+\s*:?\s*$/gm)];
  return matches.map((match, index) => {
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? source.length;
    const body = source.slice(start, end);
    return {
      title: requiredField(body, "Step Title", scenarioName),
      description: requiredField(body, "Step Description", scenarioName),
      actionItem:
        field(body, "Checkbox Requirement") ||
        "I confirm this step is complete.",
    };
  });
}

function requiredField(
  source: string,
  label: string,
  context?: string,
): string {
  const value = field(source, label);
  if (!value) {
    throw new Error(
      `Add **${label}:**${context ? ` in ${context}` : ""}.`,
    );
  }
  return value;
}

function field(source: string, label: string): string {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`\\*\\*${escaped}:\\*\\*\\s*([^\\n]*)`, "i").exec(
    source,
  );
  return match?.[1]?.trim() ?? "";
}
