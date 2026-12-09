import { createHash, randomBytes } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { zipSync, strToU8 } from "fflate";
import { getCurrentUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { hashToken, newToken, siteUrl } from "@/lib/escala";

// Botão "Baixar kit" (Escala → Instalar no computador): monta o .zip com a skill
// /escala do Claude (Radar e ofertas), o WhatsApp (WAHA) e o Prospectador, e um
// .env com uma chave nova da empresa já preenchida. POST (e conferindo a origem)
// porque cria a chave.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROOT = process.cwd();
const KIT = path.join(ROOT, "tools", "hub-local");
const SKILL_KIT = path.join(ROOT, "tools", "escala-kit");
const PROSPECTOR_FILES = ["bridge.py", "compose.hub.yml", "install.ps1"];
const BOM = new Uint8Array([0xef, 0xbb, 0xbf]);

async function walk(dir: string, base = ""): Promise<string[]> {
  const out: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "dados" || entry.name === ".env" || entry.name.endsWith(".log") || entry.name === "__pycache__") continue;
    const rel = base ? `${base}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...(await walk(path.join(dir, entry.name), rel)));
    else out.push(rel);
  }
  return out;
}

/** O Windows PowerShell 5.1 só lê acentos de .ps1 com BOM. */
function withBom(name: string, data: Uint8Array): Uint8Array {
  if (!name.endsWith(".ps1") || (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf)) return data;
  const out = new Uint8Array(data.length + 3);
  out.set(BOM);
  out.set(data, 3);
  return out;
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin && origin !== siteUrl()) return new Response("Origem não permitida.", { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.redirect(new URL("/login", request.url), 303);
  if (!user.permissions["escala.manage"]) return new Response("Você não tem permissão para baixar o kit.", { status: 403 });

  const token = newToken();
  const supabase = await createClient();
  const { error } = await supabase.from("escala_keys").insert({ token_hash: hashToken(token), hint: `${token.slice(0, 8)}…${token.slice(-4)}` });
  if (error) return new Response("Não consegui criar a chave do kit. Tente de novo.", { status: 500 });

  const wahaKey = randomBytes(24).toString("base64url");
  const env = [
    "# HubSystem no computador. Esta chave dá acesso ao Escala da sua empresa: não envie para ninguém.",
    `HUB_URL=${siteUrl()}`,
    `HUB_TOKEN=${token}`,
    "# WhatsApp por QR Code (WAHA): a chave vai no sistema; o hash fica no servidor.",
    `WAHA_API_KEY=${wahaKey}`,
    `WAHA_API_KEY_HASH=sha512:${createHash("sha512").update(wahaKey).digest("hex")}`,
    "NGROK_AUTHTOKEN=",
    "NGROK_URL=",
    "",
  ].join("\r\n");

  const files: Record<string, Uint8Array> = {};
  for (const rel of await walk(KIT)) files[`HubSystem/${rel}`] = withBom(rel, new Uint8Array(await readFile(path.join(KIT, rel))));
  for (const name of PROSPECTOR_FILES) {
    files[`HubSystem/prospectador/${name}`] = withBom(name, new Uint8Array(await readFile(path.join(ROOT, "scripts", "prospectador", name))));
  }
  for (const rel of await walk(SKILL_KIT)) {
    if (rel === "config.exemplo.json") continue;
    files[`HubSystem/claude/${rel}`] = withBom(rel, new Uint8Array(await readFile(path.join(SKILL_KIT, rel))));
  }
  files["HubSystem/.env"] = strToU8(env);

  const zip = zipSync(files, { level: 6, mtime: new Date() });
  const day = new Date().toISOString().slice(0, 10);
  return new Response(Buffer.from(zip), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="HubSystem-kit-${day}.zip"`,
      "Cache-Control": "private, no-store",
    },
  });
}
