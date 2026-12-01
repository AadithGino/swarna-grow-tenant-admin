import { env } from "@/src/config/env";
import { TOKEN_KEYS } from "@/src/lib/auth-token-storage";

type PresignResult = {
  uploadId: string;
  uploadUrl: string;
  method: string;
  headers: Record<string, string>;
};

type UploadCompleteResult = {
  uploadId: string;
  status: string;
  viewUrl?: string;
};

/** Same-origin upload proxy (API → S3) requires the session Bearer on the PUT. */
function authHeadersForUploadUrl(uploadUrl: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const host = new URL(uploadUrl).hostname;
    if (host.includes("amazonaws.com")) return {};
    for (const key of [
      TOKEN_KEYS.customer.access,
      TOKEN_KEYS.tenant.access,
      TOKEN_KEYS.agent.access,
      TOKEN_KEYS.platform.access,
    ]) {
      const token = localStorage.getItem(key);
      if (token) return { Authorization: `Bearer ${token}` };
    }
  } catch {
    /* ignore */
  }
  return {};
}

export async function uploadFileViaPresign(
  file: File,
  presign: (input: {
    purpose: string;
    fileName: string;
    contentType: string;
    sizeBytes: number;
  }) => Promise<PresignResult>,
  purpose: string,
  complete?: (uploadId: string) => Promise<UploadCompleteResult>,
  /** Extra headers for the binary PUT (e.g. Authorization when uploadUrl is same-origin). */
  putHeaders?: Record<string, string>,
): Promise<string> {
  const contentType = file.type || "application/octet-stream";
  const result = await presign({
    purpose,
    fileName: file.name,
    contentType,
    sizeBytes: file.size,
  });
  if (result.uploadUrl && !env.useMocks) {
    const put = await fetch(result.uploadUrl, {
      method: result.method || "PUT",
      headers: {
        ...(result.headers ?? {}),
        "Content-Type": contentType,
        ...authHeadersForUploadUrl(result.uploadUrl),
        ...(putHeaders ?? {}),
      },
      body: file,
    });
    if (!put.ok) throw new Error("Upload to storage failed");
  }
  if (complete) {
    await complete(result.uploadId);
  }
  return result.uploadId;
}
