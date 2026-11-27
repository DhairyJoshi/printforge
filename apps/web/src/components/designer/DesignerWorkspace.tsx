"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  AlignCenterHorizontal,
  ArrowLeft,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  FileSpreadsheet,
  FileUp,
  ImagePlus,
  Layers,
  LayoutGrid,
  Loader2,
  Minus,
  Plus,
  Save,
  Trash2,
  Type,
  UploadCloud,
} from "lucide-react";
import {
  STORE_DEFAULTS,
  calculateProductQuote,
  createProportionalMeasurer,
  fitTextToPlaceholder,
  type CanvasState,
  type PrintZone,
} from "@printforge/domain";
import type { CatalogProduct, CatalogTemplate } from "@/server/catalog";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { useToast } from "@/components/ui/ToastProvider";
import type { DesignerElement } from "./PrintDesignerCanvas";

const PrintDesignerCanvas = dynamic(
  () => import("./PrintDesignerCanvas").then((m) => m.PrintDesignerCanvas),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-90 w-full max-w-lg items-center justify-center rounded-xl border border-border bg-card font-mono text-xs text-muted-foreground shadow-sm">
        Loading Konva print canvas...
      </div>
    ),
  },
);

export interface InitialSavedDesignPayload {
  id: string;
  name: string;
  templateId: string | null;
  canvasState: CanvasState | null;
  uploadedAssetPath: string | null;
  elementSignedUrls: Record<string, string>;
}

interface DesignerWorkspaceProps {
  product: CatalogProduct;
  initialConfig: {
    widthMm: number;
    heightMm: number;
    materialId: string;
    orientation: "portrait" | "landscape" | "square";
    quantity: number;
  };
  isAuthenticated: boolean;
  initialDesign?: InitialSavedDesignPayload | null;
  initialTemplateId?: string;
}

type StudioToolTab = "templates" | "text" | "uploads" | "csv" | "layers";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const FONT_OPTIONS = ["Space Grotesk", "IBM Plex Sans", "JetBrains Mono"] as const;

const BRAND_SWATCHES = [
  "#18181B",
  "#3D3BF3",
  "#4F46E5",
  "#0EA5E9",
  "#059669",
  "#DC2626",
  "#D97706",
] as const;

const STUDIO_TOOLS: {
  id: StudioToolTab;
  label: string;
  icon: typeof Type;
}[] = [
  { id: "templates", label: "Templates", icon: LayoutGrid },
  { id: "text", label: "Text", icon: Type },
  { id: "uploads", label: "Uploads", icon: UploadCloud },
  { id: "csv", label: "Bulk CSV", icon: FileSpreadsheet },
  { id: "layers", label: "Layers", icon: Layers },
];

function buildElementsFromTemplate(
  template: CatalogTemplate | undefined,
  product: CatalogProduct,
  configWidthMm: number,
  configHeightMm: number,
): DesignerElement[] {
  const safe = product.printSpec.safeMarginMm;
  const targetZoneW = Math.max(8, configWidthMm - safe * 2);
  const targetZoneH = Math.max(8, configHeightMm - safe * 2);

  if (!template || template.placeholders.length === 0) {
    return [
      {
        id: "el-title",
        kind: "text",
        zoneId: template?.printZones[0]?.id ?? "main-print",
        xMm: Number((safe + 4).toFixed(2)),
        yMm: Number((safe + targetZoneH * 0.28).toFixed(2)),
        widthMm: Number(Math.max(10, targetZoneW - 8).toFixed(2)),
        heightMm: Number(Math.max(8, targetZoneH * 0.32).toFixed(2)),
        rotationDeg: 0,
        text: "PRINTFORGE",
        fontFamily: "Space Grotesk",
        fontSizePt: 24,
        minFontPt: 6,
        maxFontPt: 48,
        minTracking: -25,
        shrinkToFit: true,
        align: "center",
        colorHex: "#18181B",
      },
    ];
  }

  const baseW = product.printSpec.defaultWidthMm || configWidthMm;
  const baseH = product.printSpec.defaultHeightMm || configHeightMm;
  const scaleX = configWidthMm / baseW;
  const scaleY = configHeightMm / baseH;

  return template.placeholders.map((ph, idx) => {
    const wMm = Math.min(
      targetZoneW - 2,
      Math.max(8, Number((ph.widthMm * scaleX).toFixed(2))),
    );
    const hMm = Math.min(
      targetZoneH - 2,
      Math.max(6, Number((ph.heightMm * scaleY).toFixed(2))),
    );
    const xMm = Math.min(
      safe + targetZoneW - wMm,
      Math.max(safe, Number((ph.xMm * scaleX).toFixed(2))),
    );
    const yMm = Math.min(
      safe + targetZoneH - hMm,
      Math.max(safe, Number((ph.yMm * scaleY).toFixed(2))),
    );
    const starterText =
      ph.defaultText ??
      (ph.kind === "csv_field" ? `{{${ph.key}}}` : ph.label.toUpperCase());

    return {
      id: `el-${ph.key}-${idx}`,
      kind: ph.kind === "image" ? "image" : "text",
      zoneId: ph.zoneId || template.printZones[0]?.id || "main-print",
      xMm,
      yMm,
      widthMm: wMm,
      heightMm: hMm,
      rotationDeg: 0,
      text: starterText,
      fontFamily: ph.fontFamily,
      fontSizePt: Math.min(ph.maxFontPt, Math.max(ph.minFontPt, ph.maxFontPt)),
      minFontPt: ph.minFontPt,
      maxFontPt: ph.maxFontPt,
      minTracking: ph.minTracking,
      shrinkToFit: ph.shrinkToFit,
      align: ph.align,
      colorHex: ph.colorHex,
    };
  });
}

export function DesignerWorkspace({
  product,
  initialConfig,
  isAuthenticated,
  initialDesign = null,
  initialTemplateId,
}: DesignerWorkspaceProps) {
  const router = useRouter();
  const toast = useToast();
  const exporterRef = useRef<(() => string | null) | null>(null);
  const measurer = useMemo(() => createProportionalMeasurer(), []);

  const [activeTemplateId, setActiveTemplateId] = useState<string>(() => {
    const requested =
      initialTemplateId ?? initialDesign?.templateId ?? product.templates[0]?.id;
    const match = product.templates.find((t) => t.id === requested);
    return match?.id ?? product.templates[0]?.id ?? "";
  });

  const template = useMemo(
    () =>
      product.templates.find((t) => t.id === activeTemplateId) ??
      product.templates[0],
    [activeTemplateId, product.templates],
  );

  const zones: PrintZone[] = useMemo(() => {
    const safe = product.printSpec.safeMarginMm;
    const baseZone = template?.printZones[0];
    const resolvedShape =
      template?.printZones[0]?.shape ??
      initialDesign?.canvasState?.zoneShape ??
      "rect";
    return [
      {
        id: baseZone?.id ?? "main-print",
        label: baseZone?.label ?? "Printable Safe Zone",
        xMm: safe,
        yMm: safe,
        widthMm: Math.max(8, initialConfig.widthMm - safe * 2),
        heightMm: Math.max(8, initialConfig.heightMm - safe * 2),
        shape: resolvedShape,
      },
    ];
  }, [
    template,
    initialDesign?.canvasState?.zoneShape,
    product.printSpec.safeMarginMm,
    initialConfig.widthMm,
    initialConfig.heightMm,
  ]);

  const primaryZone = zones[0]!;

  const [mode, setMode] = useState<"designer" | "upload">(() =>
    initialDesign &&
    initialDesign.uploadedAssetPath &&
    !initialDesign.canvasState
      ? "upload"
      : "designer",
  );
  const [activeTool, setActiveTool] = useState<StudioToolTab>("text");
  const [zoom, setZoom] = useState(1);
  const [designName, setDesignName] = useState(
    initialDesign?.name ?? `${product.name} Draft`,
  );

  const [elements, setElements] = useState<DesignerElement[]>(() => {
    if (
      initialDesign?.canvasState &&
      initialDesign.canvasState.elements.length > 0
    ) {
      return initialDesign.canvasState.elements.map((el) => ({
        ...el,
        imageDataUrl: el.assetPath
          ? initialDesign.elementSignedUrls[el.assetPath]
          : undefined,
      }));
    }
    const startingTemplate =
      product.templates.find(
        (t) =>
          t.id === (initialTemplateId ?? initialDesign?.templateId),
      ) ?? product.templates[0];
    return buildElementsFromTemplate(
      startingTemplate,
      product,
      initialConfig.widthMm,
      initialConfig.heightMm,
    );
  });
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    if (
      initialDesign?.canvasState &&
      initialDesign.canvasState.elements.length > 0
    ) {
      return initialDesign.canvasState.elements[0]?.id ?? null;
    }
    const startingTemplate =
      product.templates.find(
        (t) =>
          t.id === (initialTemplateId ?? initialDesign?.templateId),
      ) ?? product.templates[0];
    const built = buildElementsFromTemplate(
      startingTemplate,
      product,
      initialConfig.widthMm,
      initialConfig.heightMm,
    );
    return built[0]?.id ?? null;
  });

  const [uploadedFile, setUploadedFile] = useState<{
    path: string;
    fileName: string;
    format: string;
    aiCompatibility: string;
  } | null>(() => {
    if (!initialDesign?.uploadedAssetPath) return null;
    const rawName =
      initialDesign.uploadedAssetPath.split("/").pop() ?? "artwork";
    const ext = rawName.split(".").pop()?.toLowerCase() ?? "file";
    return {
      path: initialDesign.uploadedAssetPath,
      fileName: rawName,
      format: ext,
      aiCompatibility: "not_applicable",
    };
  });
  const [uploading, setUploading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingCsv, setUploadingCsv] = useState(false);
  const [csvBatch, setCsvBatch] = useState<{
    path: string;
    fileName: string;
    rowCount: number;
    headers: string[];
    worstCaseRow: Record<string, string>;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [savedDesignId, setSavedDesignId] = useState<string | null>(
    initialDesign?.id ?? null,
  );
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  const selectedElement = useMemo(
    () => elements.find((e) => e.id === selectedId) ?? null,
    [elements, selectedId],
  );

  const quote = useMemo(
    () =>
      calculateProductQuote({
        pricingRules: product.pricingRules,
        printSpec: product.printSpec,
        selection: initialConfig,
        taxConfig: {
          currency: STORE_DEFAULTS.currency,
          taxLabel: STORE_DEFAULTS.taxLabel,
          taxRate: product.taxRateOverride ?? STORE_DEFAULTS.taxRate,
        },
      }),
    [product, initialConfig],
  );

  const fittingWarnings = useMemo(() => {
    const warnings: string[] = [];
    for (const el of elements) {
      if (el.kind === "text" && el.text) {
        const res = fitTextToPlaceholder({
          text: el.text,
          placeholder: {
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            minFontPt: el.minFontPt ?? 6,
            maxFontPt: el.fontSizePt ?? el.maxFontPt ?? 24,
            minTracking: el.minTracking ?? -25,
            shrinkToFit: el.shrinkToFit ?? true,
          },
          measurer,
        });
        if (res.warning) {
          warnings.push(res.warning);
        }
      }
    }
    return warnings;
  }, [elements, measurer]);

  const handleApplyTemplate = (nextTemplate: CatalogTemplate) => {
    setActiveTemplateId(nextTemplate.id);
    const nextElements = buildElementsFromTemplate(
      nextTemplate,
      product,
      initialConfig.widthMm,
      initialConfig.heightMm,
    );
    setMode("designer");
    setElements(nextElements);
    setSelectedId(nextElements[0]?.id ?? null);
    toast.success(`Loaded template "${nextTemplate.name}".`);
  };

  const registerExporter = useCallback((fn: () => string | null) => {
    exporterRef.current = fn;
  }, []);

  const handleUpdateElement = useCallback(
    (id: string, patch: Partial<DesignerElement>) => {
      setElements((prev) =>
        prev.map((el) => (el.id === id ? { ...el, ...patch } : el)),
      );
    },
    [],
  );

  const addTextPreset = (preset: {
    text: string;
    fontFamily: string;
    fontSizePt: number;
    colorHex: string;
    heightMm?: number;
  }) => {
    const id = `el-text-${Date.now()}`;
    const newEl: DesignerElement = {
      id,
      kind: "text",
      zoneId: primaryZone.id,
      xMm: Number((primaryZone.xMm + 4).toFixed(2)),
      yMm: Number((primaryZone.yMm + 4).toFixed(2)),
      widthMm: Number(Math.max(12, primaryZone.widthMm * 0.68).toFixed(2)),
      heightMm: preset.heightMm ?? 14,
      rotationDeg: 0,
      text: preset.text,
      fontFamily: preset.fontFamily,
      fontSizePt: preset.fontSizePt,
      colorHex: preset.colorHex,
    };
    setMode("designer");
    setElements((prev) => [...prev, newEl]);
    setSelectedId(id);
  };

  const handleAddText = () => {
    addTextPreset({
      text: "CUSTOM TEXT",
      fontFamily: "IBM Plex Sans",
      fontSizePt: 16,
      colorHex: "#3D3BF3",
    });
  };

  const handleDuplicateSelected = () => {
    if (!selectedElement) return;
    const id = `el-copy-${Date.now()}`;
    const maxX = primaryZone.xMm + primaryZone.widthMm - selectedElement.widthMm;
    const maxY = primaryZone.yMm + primaryZone.heightMm - selectedElement.heightMm;
    setElements((prev) => [
      ...prev,
      {
        ...selectedElement,
        id,
        xMm: Number(Math.min(maxX, selectedElement.xMm + 3).toFixed(2)),
        yMm: Number(Math.min(maxY, selectedElement.yMm + 3).toFixed(2)),
      },
    ]);
    setSelectedId(id);
  };

  const handleCenterSelected = () => {
    if (!selectedElement) return;
    const centerX = primaryZone.xMm + (primaryZone.widthMm - selectedElement.widthMm) / 2;
    const centerY = primaryZone.yMm + (primaryZone.heightMm - selectedElement.heightMm) / 2;
    handleUpdateElement(selectedElement.id, {
      xMm: Number(Math.max(primaryZone.xMm, centerX).toFixed(2)),
      yMm: Number(Math.max(primaryZone.yMm, centerY).toFixed(2)),
    });
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    const dataUrl = await new Promise<string | null>((resolve) => {
      reader.onload = () =>
        resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(file);
    });
    if (!dataUrl) return;

    const boxSize = Math.min(primaryZone.widthMm, primaryZone.heightMm) * 0.36;
    const centerX = primaryZone.xMm + (primaryZone.widthMm - boxSize) / 2;
    const centerY = primaryZone.yMm + (primaryZone.heightMm - boxSize) / 2;
    const id = `el-logo-${Date.now()}`;

    setMode("designer");
    setElements((prev) => [
      ...prev,
      {
        id,
        kind: "image",
        zoneId: primaryZone.id,
        xMm: Number(Math.max(primaryZone.xMm, centerX).toFixed(2)),
        yMm: Number(Math.max(primaryZone.yMm, centerY).toFixed(2)),
        widthMm: Number(Math.max(10, boxSize).toFixed(2)),
        heightMm: Number(Math.max(10, boxSize).toFixed(2)),
        rotationDeg: 0,
        imageDataUrl: dataUrl,
        assetPath: file.name,
      },
    ]);
    setSelectedId(id);

    if (!isAuthenticated) {
      toast.info(
        "Sign in before saving or checking out so your logo uploads permanently.",
      );
      return;
    }

    setUploadingLogo(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("kind", "canvas_logo");
      const res = await fetch("/api/v1/uploads/artwork", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Logo upload failed.");
        return;
      }
      setElements((prev) =>
        prev.map((el) =>
          el.id === id ? { ...el, assetPath: json.path } : el,
        ),
      );
      toast.success(`Uploaded logo "${file.name}" to workspace storage.`);
    } catch {
      toast.error("Network error uploading logo to storage.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleUploadFinishedArtwork = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAuthenticated) {
      router.push(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/uploads/artwork", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Upload failed.");
        return;
      }
      setUploadedFile(json);
      toast.success(
        json.aiCompatibility === "staff_proof_required"
          ? `Uploaded ${json.fileName}. Non-PDF Illustrator binary detected — PrintForge staff will render your v1 proof.`
          : `Uploaded ${json.fileName} (${json.format.toUpperCase()}) securely.`,
      );
    } catch {
      toast.error("Network error during upload.");
    } finally {
      setUploading(false);
    }
  };

  const handleOpenProofPreview = () => {
    const dataUrl = exporterRef.current?.() ?? null;
    if (dataUrl) {
      setProofPreviewUrl(dataUrl);
    }
  };

  const buildCanvasSnapshot = () =>
    mode === "designer"
      ? {
          version: 1 as const,
          widthMm: initialConfig.widthMm,
          heightMm: initialConfig.heightMm,
          zoneShape: primaryZone.shape,
          elements: elements.map((el) => ({
            id: el.id,
            kind: el.kind,
            zoneId: el.zoneId,
            xMm: el.xMm,
            yMm: el.yMm,
            widthMm: el.widthMm,
            heightMm: el.heightMm,
            rotationDeg: el.rotationDeg,
            text: el.text,
            fontFamily: el.fontFamily,
            fontSizePt: el.fontSizePt,
            minFontPt: el.minFontPt,
            maxFontPt: el.maxFontPt,
            minTracking: el.minTracking,
            shrinkToFit: el.shrinkToFit,
            align: el.align,
            colorHex: el.colorHex,
            assetPath: el.assetPath,
          })),
        }
      : null;

  const handleSaveDesign = async () => {
    if (!isAuthenticated) {
      router.push(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return;
    }

    if (uploadingLogo) {
      toast.info("Wait for logo upload to finish before saving.");
      return;
    }

    setSaving(true);
    try {
      const previewDataUrl =
        mode === "designer" ? exporterRef.current?.() ?? undefined : undefined;
      const canvasState = buildCanvasSnapshot();
      const persistedTemplateId =
        template && UUID_REGEX.test(template.id) ? template.id : null;

      const res = await fetch("/api/v1/designs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          designId: savedDesignId,
          productSlug: product.slug,
          templateId: persistedTemplateId,
          name: designName.trim() || `${product.name} Draft`,
          config: initialConfig,
          canvasState,
          uploadedAssetPath: uploadedFile?.path ?? null,
          previewDataUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to save design.");
        return;
      }
      setSavedDesignId(json.design.id);
      if (typeof window !== "undefined") {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.set("designId", json.design.id);
        window.history.replaceState({}, "", nextUrl.toString());
      }
      toast.success(
        json.updated
          ? `Updated "${json.design.name}"!`
          : `Saved "${json.design.name}" to your account!`,
      );
    } catch {
      toast.error("Failed to save design.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSavedDesign = async () => {
    if (!savedDesignId) return;

    setDeleting(true);
    try {
      const res = await fetch(
        `/api/v1/designs/${encodeURIComponent(savedDesignId)}`,
        { method: "DELETE" },
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to delete design.");
        return;
      }
      setDeleteModalOpen(false);
      toast.success(`Deleted "${designName.trim() || "saved design"}".`);
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Network error deleting design.");
    } finally {
      setDeleting(false);
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!isAuthenticated) {
      router.push(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return;
    }

    setUploadingCsv(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/uploads/csv", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "CSV upload failed.");
        return;
      }
      setCsvBatch(json);
      toast.success(
        `Loaded ${json.rowCount} variable rows (${json.headers.join(", ")}). Use {{column}} tokens in text layers.`,
      );
    } catch {
      toast.error("Network error during CSV upload.");
    } finally {
      setUploadingCsv(false);
    }
  };

  const handleProceedToCheckout = async () => {
    if (!isAuthenticated) {
      router.push(
        `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`,
      );
      return;
    }

    setCheckingOut(true);
    try {
      const previewDataUrl =
        mode === "designer" ? exporterRef.current?.() ?? undefined : undefined;
      const res = await fetch("/api/v1/checkout/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productSlug: product.slug,
          savedDesignId,
          config: initialConfig,
          canvasState: buildCanvasSnapshot(),
          uploadedAssetPath: uploadedFile?.path ?? null,
          csvUploadPath: csvBatch?.path ?? null,
          csvRowCount: csvBatch?.rowCount ?? 0,
          previewDataUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Unable to start Stripe checkout.");
        return;
      }
      if (json.checkoutUrl) {
        window.location.assign(json.checkoutUrl);
      }
    } catch {
      toast.error("Network error while starting checkout.");
    } finally {
      setCheckingOut(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-background lg:h-screen lg:overflow-hidden">
      {/* Main 3-Pane Studio Workspace (No Header) */}
      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Navigation Rail + Expandable Tool Drawer */}
        <aside className="flex shrink-0 flex-col border-b border-border/80 bg-card lg:flex-row lg:border-b-0 lg:border-r">
          <nav
            aria-label="Designer tool tabs"
            className="flex flex-row items-center justify-around border-b border-border/60 bg-secondary/40 px-2 py-2 lg:w-18 lg:flex-col lg:justify-start lg:gap-2 lg:border-b-0 lg:border-r lg:py-4"
          >
            <Link
              href="/dashboard"
              aria-label="Back to Dashboard"
              title="Back to Dashboard"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            {STUDIO_TOOLS.map((tool) => {
              const Icon = tool.icon;
              const isActive = activeTool === tool.id;
              return (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setActiveTool(tool.id)}
                  className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl px-2.5 py-2 text-[11px] font-medium transition-colors ${
                    isActive
                      ? "bg-accent text-primary shadow-2xs"
                      : "text-muted-foreground hover:bg-card hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Left Drawer Panel */}
          <div className="w-full space-y-4 overflow-y-auto p-4 lg:w-66">
            {activeTool === "templates" && (
              <>
                <div>
                  <h2 className="font-heading text-sm font-bold text-foreground">
                    Print Templates
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Switch calibrated layouts and safe-zone shapes for this product.
                  </p>
                </div>

                <div className="space-y-2.5">
                  {product.templates.map((tpl) => {
                    const isSelected = tpl.id === template?.id;
                    const shape = tpl.printZones[0]?.shape ?? "rect";
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleApplyTemplate(tpl)}
                        className={`w-full cursor-pointer rounded-xl border p-3 text-left transition-colors ${
                          isSelected
                            ? "border-primary bg-accent text-accent-foreground shadow-2xs"
                            : "border-border bg-secondary/40 hover:border-primary/50 hover:bg-card"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-foreground">
                            {tpl.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-card px-2 py-0.5 font-mono text-[10px] uppercase text-primary">
                            {shape}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                          {tpl.placeholders.length} placeholder
                          {tpl.placeholders.length === 1 ? "" : "s"}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {activeTool === "text" && (
              <>
                <div>
                  <h2 className="font-heading text-sm font-bold text-foreground">
                    Text &amp; Typography
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Click to add text blocks inside the locked print zone.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAddText}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90"
                >
                  <Type className="h-3.5 w-3.5" />
                  Add Text
                </button>

                <div className="space-y-2 pt-1">
                  <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Quick Styles
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      addTextPreset({
                        text: "EVENT TITLE",
                        fontFamily: "Space Grotesk",
                        fontSizePt: 28,
                        colorHex: "#18181B",
                        heightMm: 18,
                      })
                    }
                    className="w-full cursor-pointer rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
                  >
                    <span className="block font-heading text-base font-bold text-foreground">
                      Add a heading
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addTextPreset({
                        text: "DIVISION EDITION 2026",
                        fontFamily: "IBM Plex Sans",
                        fontSizePt: 14,
                        colorHex: "#3D3BF3",
                        heightMm: 12,
                      })
                    }
                    className="w-full cursor-pointer rounded-xl border border-border bg-secondary/40 px-3.5 py-2.5 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
                  >
                    <span className="block text-sm font-semibold text-foreground">
                      Add a subheading
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      addTextPreset({
                        text: "300 DPI VERIFIED",
                        fontFamily: "JetBrains Mono",
                        fontSizePt: 10,
                        colorHex: "#18181B",
                        heightMm: 10,
                      })
                    }
                    className="w-full cursor-pointer rounded-xl border border-border bg-secondary/40 px-3.5 py-2 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
                  >
                    <span className="block font-mono text-xs text-muted-foreground">
                      Add mono badge
                    </span>
                  </button>
                </div>

                {selectedElement?.kind === "text" && (
                  <div className="space-y-2 border-t border-border/70 pt-3">
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Quick Colors
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {BRAND_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Set color ${hex}`}
                          onClick={() =>
                            handleUpdateElement(selectedElement.id, { colorHex: hex })
                          }
                          className={`h-7 w-7 cursor-pointer rounded-full border transition-transform hover:scale-110 ${
                            selectedElement.colorHex === hex
                              ? "ring-2 ring-primary ring-offset-2"
                              : "border-border"
                          }`}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            {activeTool === "uploads" && (
              <>
                <div>
                  <h2 className="font-heading text-sm font-bold text-foreground">
                    Media &amp; Artwork
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Drop logos onto the canvas or upload print-ready PDF/AI files.
                  </p>
                </div>

                <label className="flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-primary/40 bg-accent/40 px-4 py-6 text-center transition-colors hover:bg-accent/70">
                  {uploadingLogo ? (
                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-primary" />
                  )}
                  <span className="text-xs font-semibold text-foreground">
                    {uploadingLogo
                      ? "Uploading Logo..."
                      : "Add Logo (PNG/SVG/JPG)"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Persisted to workspace storage
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/svg+xml,image/jpeg,image/webp"
                    onChange={handleLogoFileChange}
                    disabled={uploadingLogo}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => setMode("upload")}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <FileUp className="h-3.5 w-3.5 text-primary" />
                  Upload Full Print Artwork
                </button>
              </>
            )}

            {activeTool === "csv" && (
              <>
                <div>
                  <h2 className="font-heading text-sm font-bold text-foreground">
                    Bulk CSV Merge
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Upload rows to auto-generate bib numbers or name tags per row.
                  </p>
                </div>

                <label className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-2xs transition-opacity hover:opacity-90">
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  {uploadingCsv ? "Parsing .CSV..." : "Attach .CSV"}
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    disabled={uploadingCsv}
                    className="sr-only"
                  />
                </label>

                {csvBatch ? (
                  <div className="space-y-2.5 rounded-xl border border-border bg-secondary/40 p-3 text-xs">
                    <div className="font-mono font-semibold text-foreground">
                      {csvBatch.fileName} · {csvBatch.rowCount} rows
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Click a column chip to insert into your canvas:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {csvBatch.headers.map((header) => (
                        <button
                          key={header}
                          type="button"
                          onClick={() =>
                            addTextPreset({
                              text: `{{${header}}}`,
                              fontFamily: "Space Grotesk",
                              fontSizePt: 20,
                              colorHex: "#18181B",
                            })
                          }
                          className="cursor-pointer rounded-full bg-accent px-2.5 py-1 font-mono text-[11px] font-medium text-accent-foreground transition-colors hover:bg-primary hover:text-primary-foreground"
                        >
                          + {"{{"}
                          {header}
                          {"}}"}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="rounded-xl bg-secondary/40 p-3 text-xs leading-relaxed text-muted-foreground">
                    Use <code>{"{{column}}"}</code> syntax inside any text layer
                    for automated server print merging.
                  </p>
                )}
              </>
            )}

            {activeTool === "layers" && (
              <>
                <div>
                  <h2 className="font-heading text-sm font-bold text-foreground">
                    Canvas Layers ({elements.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Select any layer inside the locked printable zone.
                  </p>
                </div>

                <div className="space-y-2">
                  {elements.map((el) => {
                    const isSelected = el.id === selectedId;
                    return (
                      <button
                        key={el.id}
                        type="button"
                        onClick={() => {
                          setMode("designer");
                          setSelectedId(el.id);
                        }}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                          isSelected
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-background hover:bg-secondary/50"
                        }`}
                      >
                        <span className="truncate font-medium">
                          {el.kind === "text"
                            ? el.text || "Empty text"
                            : el.assetPath || "Image layer"}
                        </span>
                        <span className="ml-2 shrink-0 rounded-full bg-card px-2 py-0.5 font-mono text-[10px] uppercase text-muted-foreground">
                          {el.kind}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Center Studio Drafting Stage */}
        <section className="studio-desk-grid flex flex-1 flex-col items-center overflow-auto px-4 py-5 sm:px-8">
          {/* Mode & Contextual Floating Toolbar */}
          <div className="mb-4 flex w-full max-w-3xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-card px-3 py-2 shadow-xs">
            <div className="flex items-center rounded-full bg-secondary p-0.5">
              <button
                type="button"
                onClick={() => setMode("designer")}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === "designer"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                In-Browser Designer
              </button>
              <button
                type="button"
                onClick={() => setMode("upload")}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === "upload"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Upload Artwork (PDF / SVG / AI / PNG)
              </button>
            </div>

            {mode === "designer" && (
              <div className="flex flex-wrap items-center gap-1.5">
                {selectedElement && (
                  <>
                    <button
                      type="button"
                      onClick={handleCenterSelected}
                      title="Center in print zone"
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <AlignCenterHorizontal className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Center</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDuplicateSelected}
                      title="Duplicate layer"
                      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Duplicate</span>
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={handleOpenProofPreview}
                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <Eye className="h-3.5 w-3.5 text-primary" />
                  Real-Time Proof Preview
                </button>

                <div className="flex items-center gap-0.5 pl-1">
                  <button
                    type="button"
                    aria-label="Zoom out"
                    onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(1))))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-10 text-center font-mono text-xs font-medium text-foreground">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in"
                    onClick={() => setZoom((z) => Math.min(1.3, Number((z + 0.1).toFixed(1))))}
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {mode === "designer" ? (
            <div className="my-auto flex w-full items-center justify-center">
              <PrintDesignerCanvas
                widthMm={initialConfig.widthMm}
                heightMm={initialConfig.heightMm}
                bleedMm={product.printSpec.bleedMm}
                zones={zones}
                elements={elements}
                selectedId={selectedId}
                zoom={zoom}
                onSelect={setSelectedId}
                onUpdateElement={handleUpdateElement}
                onRegisterExporter={registerExporter}
              />
            </div>
          ) : (
            <div className="my-auto flex w-full max-w-lg flex-col items-center justify-center rounded-3xl border-2 border-dashed border-primary/35 bg-card p-10 text-center shadow-sm">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-accent text-primary">
                <FileUp className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-heading text-xl font-bold">
                Upload Print-Ready Artwork
              </h2>
              <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
                Accepted formats: <strong>PDF, SVG, AI, PNG</strong> up to 25 MB.
                Target trim: {initialConfig.widthMm}×{initialConfig.heightMm}mm (+
                {product.printSpec.bleedMm}mm bleed).
              </p>

              <label className="mt-6 inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90">
                {uploading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
                {uploading ? "Uploading..." : "Select Artwork File"}
                <input
                  type="file"
                  accept=".pdf,.svg,.ai,.png"
                  onChange={handleUploadFinishedArtwork}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>

              {uploadedFile && (
                <div className="mt-5 flex items-center gap-2 rounded-full border border-border bg-accent px-4 py-2 font-mono text-xs text-accent-foreground">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  <span>{uploadedFile.fileName}</span>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right Element Inspector & Print Order Summary */}
        <aside className="flex w-full shrink-0 flex-col justify-between gap-4 overflow-y-auto border-t border-border/80 bg-card p-5 lg:w-80 lg:border-l lg:border-t-0">
          <div className="space-y-4">
            <div className="space-y-2 border-b border-border/70 pb-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-accent-foreground">
                  {product.divisionName}
                </span>
                <Link
                  href={`/configure/${product.slug}`}
                  className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-primary"
                >
                  Change Specs
                </Link>
              </div>
              <h1 className="font-heading text-lg font-bold tracking-tight">
                {product.name}
              </h1>
              <p className="font-mono text-xs text-muted-foreground">
                {initialConfig.widthMm}×{initialConfig.heightMm}mm ·{" "}
                {product.printSpec.dpi} DPI
              </p>
              <div className="pt-1">
                <label
                  htmlFor="design-name-input"
                  className="mb-1 block text-xs font-medium text-foreground"
                >
                  Design Name
                </label>
                <input
                  id="design-name-input"
                  type="text"
                  value={designName}
                  onChange={(e) => setDesignName(e.target.value)}
                  className="h-9 w-full rounded-xl border border-input bg-muted/40 px-3 text-xs font-semibold text-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            {mode === "designer" && selectedElement ? (
              <div className="space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Element Properties ({selectedElement.kind})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setElements((prev) =>
                        prev.filter((el) => el.id !== selectedElement.id),
                      );
                      setSelectedId(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>

                {selectedElement.kind === "text" && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="selected-text-value"
                        className="block text-xs font-medium text-foreground"
                      >
                        Text Content
                      </label>
                      <input
                        id="selected-text-value"
                        type="text"
                        value={selectedElement.text ?? ""}
                        onChange={(e) =>
                          handleUpdateElement(selectedElement.id, {
                            text: e.target.value,
                          })
                        }
                        className="h-10 w-full rounded-xl border border-input bg-muted/40 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="selected-font-family"
                          className="block text-xs font-medium text-foreground"
                        >
                          Font
                        </label>
                        <select
                          id="selected-font-family"
                          value={selectedElement.fontFamily ?? "Space Grotesk"}
                          onChange={(e) =>
                            handleUpdateElement(selectedElement.id, {
                              fontFamily: e.target.value,
                            })
                          }
                          className="h-9 w-full cursor-pointer rounded-xl border border-input bg-muted/40 px-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          {FONT_OPTIONS.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="selected-font-size"
                          className="block text-xs font-medium text-foreground"
                        >
                          Size (pt)
                        </label>
                        <input
                          id="selected-font-size"
                          type="number"
                          min={6}
                          max={120}
                          value={selectedElement.fontSizePt ?? 24}
                          onChange={(e) =>
                            handleUpdateElement(selectedElement.id, {
                              fontSizePt: Math.max(6, Number(e.target.value) || 12),
                            })
                          }
                          className="h-9 w-full rounded-xl border border-input bg-muted/40 px-2.5 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="selected-color"
                          className="block text-xs font-medium text-foreground"
                        >
                          Color
                        </label>
                        <input
                          id="selected-color"
                          type="color"
                          value={selectedElement.colorHex ?? "#18181B"}
                          onChange={(e) =>
                            handleUpdateElement(selectedElement.id, {
                              colorHex: e.target.value,
                            })
                          }
                          className="h-9 w-full cursor-pointer rounded-xl border border-input bg-background p-1"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="selected-rotation"
                          className="block text-xs font-medium text-foreground"
                        >
                          Rotate ({selectedElement.rotationDeg}°)
                        </label>
                        <input
                          id="selected-rotation"
                          type="range"
                          min={-180}
                          max={180}
                          value={selectedElement.rotationDeg}
                          onChange={(e) =>
                            handleUpdateElement(selectedElement.id, {
                              rotationDeg: Number(e.target.value),
                            })
                          }
                          className="w-full cursor-pointer accent-primary"
                        />
                      </div>
                    </div>
                  </>
                )}

                <p className="rounded-xl bg-secondary/45 px-3 py-2 font-mono text-[11px] text-muted-foreground">
                  Pos ({selectedElement.xMm}, {selectedElement.yMm})mm ·{" "}
                  {selectedElement.widthMm}×{selectedElement.heightMm}mm
                </p>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border p-4 text-xs text-muted-foreground">
                Select any text or logo layer on the canvas to edit typography,
                color, alignment, or rotation.
              </p>
            )}

            {fittingWarnings.length > 0 && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{fittingWarnings[0]}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-border/80 bg-secondary/40 p-4 text-xs">
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Quantity</span>
              <span className="font-mono font-semibold text-foreground">
                {initialConfig.quantity} units
              </span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Total (incl. {quote.taxLabel})</span>
              <span className="font-mono text-sm font-bold text-primary">
                {quote.formatted.totalIncTax}
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={saving || deleting || checkingOut}
                onClick={handleSaveDesign}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-secondary disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5 text-primary" />
                )}
                {isAuthenticated
                  ? savedDesignId
                    ? "Update Saved Design"
                    : "Save Design to Account"
                  : "Sign In to Save Design"}
              </button>

              <button
                type="button"
                disabled={saving || deleting || checkingOut}
                onClick={handleProceedToCheckout}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {checkingOut ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CreditCard className="h-3.5 w-3.5" />
                )}
                Checkout &amp; Pay {quote.formatted.totalIncTax}
              </button>

              {savedDesignId && (
                <button
                  type="button"
                  disabled={saving || deleting || checkingOut}
                  onClick={() => setDeleteModalOpen(true)}
                  className="inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-destructive/30 px-4 text-xs font-medium text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-60"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Saved Design
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Real-Time Proof Preview Modal */}
      {proofPreviewUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Real-Time Proof Preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-xl rounded-3xl border border-border bg-card p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="font-heading text-lg font-bold">
                  Real-Time Proof Preview
                </h2>
                <p className="font-mono text-xs text-muted-foreground">
                  {initialConfig.widthMm}×{initialConfig.heightMm}mm ·{" "}
                  {product.printSpec.dpi} DPI
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProofPreviewUrl(null)}
                className="cursor-pointer rounded-full border border-border px-4 py-1.5 text-xs font-semibold transition-colors hover:bg-secondary"
              >
                Close
              </button>
            </div>
            <div className="studio-desk-grid flex justify-center rounded-2xl border border-border p-6">
              <img
                src={proofPreviewUrl}
                alt="Real-time proof preview"
                className="max-h-80 rounded-sm bg-white object-contain shadow-md ring-1 ring-border"
              />
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={deleteModalOpen}
        title="Delete saved design?"
        description={`Permanently delete "${designName.trim() || product.name}" from your saved designs? Past orders placed with this design will remain intact.`}
        confirmLabel="Delete design"
        cancelLabel="Keep design"
        variant="danger"
        loading={deleting}
        onConfirm={handleDeleteSavedDesign}
        onCancel={() => setDeleteModalOpen(false)}
      />
    </div>
  );
}
