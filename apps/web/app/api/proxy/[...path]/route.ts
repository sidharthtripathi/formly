import { json } from "@/lib/http";

export async function GET() {
  return json({ error: "This proxy is retired. Call /api directly." }, 410);
}

export async function POST() {
  return json({ error: "This proxy is retired. Call /api directly." }, 410);
}

export async function PATCH() {
  return json({ error: "This proxy is retired. Call /api directly." }, 410);
}

export async function DELETE() {
  return json({ error: "This proxy is retired. Call /api directly." }, 410);
}
