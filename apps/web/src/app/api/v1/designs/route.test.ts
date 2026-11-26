import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetAuth = vi.fn();
const mockCreateSavedDesign = vi.fn();
const mockUpdateSavedDesign = vi.fn();
const mockListSavedDesigns = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  getAuthenticatedWorkspace: () => mockGetAuth(),
}));

vi.mock("@printforge/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@printforge/db")>();
  return {
    ...actual,
    createSavedDesign: (...args: unknown[]) => mockCreateSavedDesign(...args),
    updateSavedDesign: (...args: unknown[]) => mockUpdateSavedDesign(...args),
    listSavedDesignsForOrg: (...args: unknown[]) => mockListSavedDesigns(...args),
  };
});

import { GET, POST } from "./route";

function buildDesignsEndpoint(): string {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!baseUrl) {
    throw new Error("NEXT_PUBLIC_APP_URL must be configured.");
  }
  return new URL("/api/v1/designs", baseUrl).toString();
}

describe("Phase 3 /api/v1/designs", () => {
  beforeEach(() => {
    delete process.env.DATABASE_URL;
    vi.clearAllMocks();
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetAuth.mockResolvedValue(null);
    const getRes = await GET();
    expect(getRes.status).toBe(401);

    const postRes = await POST(
      new Request(buildDesignsEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      }),
    );
    expect(postRes.status).toBe(401);
  });

  it("rejects elements placed outside the printable zone (PRD §06)", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      email: "customer@printforge.in",
      fullName: "Test Customer",
      role: "customer",
      orgId: "org-1",
      orgName: "Test Workspace",
    });

    const req = new Request(buildDesignsEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productSlug: "custom-vinyl-sticker",
        name: "Out of bounds test",
        config: {
          widthMm: 80,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 50,
        },
        canvasState: {
          version: 1,
          widthMm: 80,
          heightMm: 80,
          elements: [
            {
              id: "el-bad",
              kind: "text",
              zoneId: "main-print",
              xMm: 65,
              yMm: 10,
              widthMm: 30,
              heightMm: 12,
              rotationDeg: 0,
              text: "OVERFLOW",
            },
          ],
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toContain("outside printable zone");
    expect(mockCreateSavedDesign).not.toHaveBeenCalled();
  });

  it("saves valid zone-constrained designs for the authenticated workspace", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      email: "customer@printforge.in",
      fullName: "Test Customer",
      role: "customer",
      orgId: "org-1",
      orgName: "Test Workspace",
    });
    mockCreateSavedDesign.mockResolvedValue({
      id: "design-123",
      name: "Volt Sticker v1",
    });

    const req = new Request(buildDesignsEndpoint(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productSlug: "custom-vinyl-sticker",
        name: "Volt Sticker v1",
        config: {
          widthMm: 80,
          heightMm: 80,
          materialId: "matte-vinyl",
          orientation: "square",
          quantity: 50,
        },
        canvasState: {
          version: 1,
          widthMm: 80,
          heightMm: 80,
          elements: [
            {
              id: "el-ok",
              kind: "text",
              zoneId: "main-print",
              xMm: 10,
              yMm: 10,
              widthMm: 50,
              heightMm: 20,
              rotationDeg: 0,
              text: "VOLT",
            },
          ],
        },
      }),
    });

    const res = await POST(req);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.design.id).toBe("design-123");
    expect(mockCreateSavedDesign).toHaveBeenCalledOnce();
  });

  it("updates an existing design in-place when designId belongs to workspace", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      email: "customer@printforge.in",
      fullName: "Test Customer",
      role: "customer",
      orgId: "org-1",
      orgName: "Test Workspace",
    });
    const existingId = "11111111-1111-4111-8111-111111111111";
    mockUpdateSavedDesign.mockResolvedValue({
      id: existingId,
      name: "Volt Sticker v2",
    });

    const res = await POST(
      new Request(buildDesignsEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designId: existingId,
          productSlug: "custom-vinyl-sticker",
          name: "Volt Sticker v2",
          config: {
            widthMm: 80,
            heightMm: 80,
            materialId: "matte-vinyl",
            orientation: "square",
            quantity: 50,
          },
          canvasState: {
            version: 1,
            widthMm: 80,
            heightMm: 80,
            elements: [
              {
                id: "el-ok",
                kind: "text",
                zoneId: "main-print",
                xMm: 10,
                yMm: 10,
                widthMm: 50,
                heightMm: 20,
                rotationDeg: 0,
                text: "UPDATED VOLT",
              },
            ],
          },
        }),
      }),
    );

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.design.id).toBe(existingId);
    expect(json.updated).toBe(true);
    expect(mockUpdateSavedDesign).toHaveBeenCalledOnce();
    expect(mockCreateSavedDesign).not.toHaveBeenCalled();
  });

  it("returns 404 when updating a designId not owned by the workspace", async () => {
    mockGetAuth.mockResolvedValue({
      userId: "user-1",
      email: "customer@printforge.in",
      fullName: "Test Customer",
      role: "customer",
      orgId: "org-1",
      orgName: "Test Workspace",
    });
    mockUpdateSavedDesign.mockResolvedValue(null);

    const res = await POST(
      new Request(buildDesignsEndpoint(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designId: "22222222-2222-4222-8222-222222222222",
          productSlug: "custom-vinyl-sticker",
          name: "Foreign Design",
          config: {
            widthMm: 80,
            heightMm: 80,
            materialId: "matte-vinyl",
            orientation: "square",
            quantity: 50,
          },
          canvasState: {
            version: 1,
            widthMm: 80,
            heightMm: 80,
            elements: [],
          },
        }),
      }),
    );

    expect(res.status).toBe(404);
    expect(mockCreateSavedDesign).not.toHaveBeenCalled();
  });
});
