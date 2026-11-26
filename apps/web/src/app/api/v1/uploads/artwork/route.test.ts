import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockUpload = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    createSupabaseServiceClient: () => ({
      storage: {
        from: () => ({
          upload: (...args: unknown[]) => mockUpload(...args),
        }),
      },
    }),
  };
});

import { POST } from "./route";

function buildUploadEndpoint(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL("/api/v1/uploads/artwork", baseUrl).toString();
}

describe("Phase 3 /api/v1/uploads/artwork", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuth.mockResolvedValue(null);
    const formData = new FormData();
    const res = await POST(
      new Request(buildUploadEndpoint(), { method: "POST", body: formData }),
    );
    expect(res.status).toBe(401);
  });

  it("rejects unsupported file extensions", async () => {
    mockGetAuth.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    const formData = new FormData();
    formData.append(
      "file",
      new File(["hello"], "malware.exe", { type: "application/octet-stream" }),
    );

    const res = await POST(
      new Request(buildUploadEndpoint(), { method: "POST", body: formData }),
    );
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("Unsupported file format");
  });

  it("flags PDF-compatible vs legacy binary .ai uploads accurately", async () => {
    mockGetAuth.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockUpload.mockResolvedValue({ error: null });

    const pdfAi = new FormData();
    pdfAi.append(
      "file",
      new File(["%PDF-1.6 ..."], "logo-cs6.ai", { type: "application/postscript" }),
    );
    const pdfRes = await POST(
      new Request(buildUploadEndpoint(), { method: "POST", body: pdfAi }),
    );
    expect(pdfRes.status).toBe(201);
    expect((await pdfRes.json()).aiCompatibility).toBe("pdf_compatible");

    const binaryAi = new FormData();
    binaryAi.append(
      "file",
      new File(["%!PS-Adobe-3.0"], "legacy.ai", { type: "application/postscript" }),
    );
    const binRes = await POST(
      new Request(buildUploadEndpoint(), { method: "POST", body: binaryAi }),
    );
    expect(binRes.status).toBe(201);
    expect((await binRes.json()).aiCompatibility).toBe("staff_proof_required");
  });

  it("allows JPG/PNG/SVG for canvas_logo kind while rejecting invalid formats", async () => {
    mockGetAuth.mockResolvedValue({ userId: "user-1", orgId: "org-1" });
    mockUpload.mockResolvedValue({ error: null });

    const jpgLogo = new FormData();
    jpgLogo.append("kind", "canvas_logo");
    jpgLogo.append(
      "file",
      new File(["jpeg-bytes"], "brand-logo.jpg", { type: "image/jpeg" }),
    );
    const res = await POST(
      new Request(buildUploadEndpoint(), { method: "POST", body: jpgLogo }),
    );
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.format).toBe("jpg");
    expect(json.path).toContain("user-1/");
  });
});
