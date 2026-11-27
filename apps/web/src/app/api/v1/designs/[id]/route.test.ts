import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockDeleteSavedDesign = vi.fn();
const mockStorageRemove = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    deleteSavedDesignForOrg: (...args: unknown[]) =>
      mockDeleteSavedDesign(...args),
    createSupabaseServiceClient: () => ({
      storage: {
        from: () => ({
          remove: (...args: unknown[]) => mockStorageRemove(...args),
        }),
      },
    }),
  };
});

import { DELETE } from "./route";

function buildDeleteEndpoint(id: string): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL(`/api/v1/designs/${id}`, baseUrl).toString();
}

describe("DELETE /api/v1/designs/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStorageRemove.mockResolvedValue({ error: null });
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuth.mockResolvedValue(null);
    const id = "11111111-1111-4111-8111-111111111111";
    const res = await DELETE(
      new Request(buildDeleteEndpoint(id), { method: "DELETE" }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(401);
  });

  it("returns 400 for non-UUID design IDs", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      orgId: "org-1",
      role: "customer",
    });
    const res = await DELETE(
      new Request(buildDeleteEndpoint("not-a-uuid"), { method: "DELETE" }),
      { params: Promise.resolve({ id: "not-a-uuid" }) },
    );
    expect(res.status).toBe(400);
    expect(mockDeleteSavedDesign).not.toHaveBeenCalled();
  });

  it("returns 404 when the design does not belong to the workspace", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      orgId: "org-1",
      role: "customer",
    });
    mockDeleteSavedDesign.mockResolvedValue(null);

    const id = "22222222-2222-4222-8222-222222222222";
    const res = await DELETE(
      new Request(buildDeleteEndpoint(id), { method: "DELETE" }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(404);
  });

  it("deletes the saved design scoped by orgId and cleans up its preview image", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      orgId: "org-1",
      role: "customer",
    });
    const id = "11111111-1111-4111-8111-111111111111";
    mockDeleteSavedDesign.mockResolvedValue({
      id,
      name: "Volt Sticker",
      previewImagePath: "user-1/preview-123.png",
    });

    const res = await DELETE(
      new Request(buildDeleteEndpoint(id), { method: "DELETE" }),
      { params: Promise.resolve({ id }) },
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ deleted: true, id });
    expect(mockDeleteSavedDesign).toHaveBeenCalledWith(id, "org-1");
    expect(mockStorageRemove).toHaveBeenCalledWith(["user-1/preview-123.png"]);
  });
});
