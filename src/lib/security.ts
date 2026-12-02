import { createHash, randomBytes, randomUUID } from "node:crypto";

export function createRoomId() {
  return `gc_${randomBytes(18).toString("base64url")}`;
}

export function createInviteToken() {
  return randomBytes(24).toString("base64url");
}

export function createIdentity() {
  return randomUUID();
}

export function identityHash(identity: string) {
  return createHash("sha256").update(identity).digest("hex");
}

export function assertIdentity(value: string | null) {
  if (!value || !/^[a-f0-9-]{36}$/i.test(value)) {
    throw new Error("A valid anonymous identity is required.");
  }
}
