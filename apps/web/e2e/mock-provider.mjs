import { createServer } from "node:http";

function getOutput(prompt) {
  if (prompt.includes("FORM_TEST_COUNT")) return JSON.stringify({ metric: "count", fieldId: null, days: null, chart: null });
  if (prompt.includes("FORM_TEST_INVALID")) return "This is intentionally invalid JSON.";
  if (prompt.includes("FORM_TEST_EDIT")) {
    const input = JSON.parse(prompt);
    const field = input.current.fields[0];
    return JSON.stringify({
      title: null, description: null, addPages: [], addFields: [],
      updateLabels: [{ id: field.id, label: "Email for updates" }], updateRequired: [],
      updateOptions: [], removeFields: [], conditions: [],
    });
  }
  return JSON.stringify({
    title: "AI event form", description: "Event registration", pages: ["Registration"],
    fields: [
      { key: "email", type: "email", label: "Email address", required: true, pageIndex: 0, options: [] },
      { key: "notes", type: "long_text", label: "Notes", required: false, pageIndex: 0, options: [] },
    ],
    conditions: [],
  });
}

createServer(async (request, response) => {
  if (request.url === "/health") {
    response.writeHead(200).end("OK");
    return;
  }
  if (request.method !== "POST" || request.url !== "/v1/chat/completions"
      || request.headers.authorization !== "Bearer formly-test-key") {
    response.writeHead(404).end();
    return;
  }
  let raw = "";
  for await (const chunk of request) raw += chunk;
  try {
    const body = JSON.parse(raw);
    const userMessage = body.messages.findLast(({ role }) => role === "user");
    const content = typeof userMessage.content === "string" ? userMessage.content :
      userMessage.content.map(({ text }) => text).join("");
    response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({
      id: "formly-test-completion", object: "chat.completion", created: 0, model: body.model,
      choices: [{ index: 0, message: { role: "assistant", content: getOutput(content) }, finish_reason: "stop" }],
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    }));
  } catch {
    response.writeHead(400).end();
  }
}).listen(13101, "127.0.0.1");
