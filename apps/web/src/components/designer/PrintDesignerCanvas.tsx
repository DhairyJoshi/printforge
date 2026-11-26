"use client";

import { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import {
  Ellipse,
  Group,
  Image as KonvaImage,
  Layer,
  Rect,
  Stage,
  Text,
  Transformer,
} from "react-konva";
import {
  PT_PER_MM,
  getZoneCornerRadiusMm,
  isPointInsideZone,
  type PrintZone,
} from "@printforge/domain";

export interface DesignerElement {
  id: string;
  kind: "text" | "image";
  zoneId: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  rotationDeg: number;
  text?: string;
  fontFamily?: string;
  fontSizePt?: number;
  minFontPt?: number;
  maxFontPt?: number;
  minTracking?: number;
  shrinkToFit?: boolean;
  align?: "left" | "center" | "right";
  colorHex?: string;
  assetPath?: string;
  imageDataUrl?: string;
}

function clampRectToZone(
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  zone: PrintZone,
): { xMm: number; yMm: number } {
  const clampedX = Math.min(
    Math.max(xMm, zone.xMm),
    Math.max(zone.xMm, zone.xMm + zone.widthMm - widthMm),
  );
  const clampedY = Math.min(
    Math.max(yMm, zone.yMm),
    Math.max(zone.yMm, zone.yMm + zone.heightMm - heightMm),
  );

  if (zone.shape === "rect") {
    return { xMm: clampedX, yMm: clampedY };
  }

  const corners: [number, number][] = [
    [clampedX, clampedY],
    [clampedX + widthMm, clampedY],
    [clampedX, clampedY + heightMm],
    [clampedX + widthMm, clampedY + heightMm],
  ];
  if (corners.every(([cx, cy]) => isPointInsideZone(cx, cy, zone))) {
    return { xMm: clampedX, yMm: clampedY };
  }

  const zoneCenterX = zone.xMm + zone.widthMm / 2;
  const zoneCenterY = zone.yMm + zone.heightMm / 2;
  const targetX = zoneCenterX - widthMm / 2;
  const targetY = zoneCenterY - heightMm / 2;

  for (let step = 1; step <= 20; step += 1) {
    const t = step / 20;
    const tryX = clampedX + (targetX - clampedX) * t;
    const tryY = clampedY + (targetY - clampedY) * t;
    const tryCorners: [number, number][] = [
      [tryX, tryY],
      [tryX + widthMm, tryY],
      [tryX, tryY + heightMm],
      [tryX + widthMm, tryY + heightMm],
    ];
    if (tryCorners.every(([cx, cy]) => isPointInsideZone(cx, cy, zone))) {
      return { xMm: tryX, yMm: tryY };
    }
  }

  return { xMm: targetX, yMm: targetY };
}

interface PrintDesignerCanvasProps {
  widthMm: number;
  heightMm: number;
  bleedMm: number;
  zones: PrintZone[];
  elements: DesignerElement[];
  selectedId: string | null;
  zoom?: number;
  onSelect: (id: string | null) => void;
  onUpdateElement: (id: string, patch: Partial<DesignerElement>) => void;
  onRegisterExporter: (exporter: () => string | null) => void;
}

function LoadedImageNode({
  el,
  pxPerMm,
  zone,
  bleedPx,
  isSelected,
  onSelect,
  onChange,
}: {
  el: DesignerElement;
  pxPerMm: number;
  zone: PrintZone;
  bleedPx: number;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<DesignerElement>) => void;
}) {
  const shapeRef = useRef<Konva.Image | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);
  const [imgObj, setImgObj] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!el.imageDataUrl) return;
    const img = new window.Image();
    if (!el.imageDataUrl.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => setImgObj(img);
    img.src = el.imageDataUrl;
  }, [el.imageDataUrl]);

  useEffect(() => {
    if (isSelected && trRef.current && shapeRef.current) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer()?.batchDraw();
    }
  }, [isSelected]);

  if (!imgObj) return null;

  const minX = bleedPx + zone.xMm * pxPerMm;
  const minY = bleedPx + zone.yMm * pxPerMm;

  return (
    <>
      <KonvaImage
        ref={shapeRef}
        image={imgObj}
        x={el.xMm * pxPerMm}
        y={el.yMm * pxPerMm}
        width={el.widthMm * pxPerMm}
        height={el.heightMm * pxPerMm}
        rotation={el.rotationDeg}
        draggable
        dragBoundFunc={(pos) => {
          const rawXMm = (pos.x - bleedPx) / pxPerMm;
          const rawYMm = (pos.y - bleedPx) / pxPerMm;
          const clamped = clampRectToZone(
            rawXMm,
            rawYMm,
            el.widthMm,
            el.heightMm,
            zone,
          );
          return {
            x: bleedPx + clamped.xMm * pxPerMm,
            y: bleedPx + clamped.yMm * pxPerMm,
          };
        }}
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={(e) => {
          const clamped = clampRectToZone(
            e.target.x() / pxPerMm,
            e.target.y() / pxPerMm,
            el.widthMm,
            el.heightMm,
            zone,
          );
          onChange({
            xMm: Number(clamped.xMm.toFixed(2)),
            yMm: Number(clamped.yMm.toFixed(2)),
          });
        }}
        onTransformEnd={() => {
          const node = shapeRef.current;
          if (!node) return;
          const nextW = Math.max(
            8,
            Math.min(zone.widthMm, (node.width() * node.scaleX()) / pxPerMm),
          );
          const nextH = Math.max(
            8,
            Math.min(zone.heightMm, (node.height() * node.scaleY()) / pxPerMm),
          );
          node.scaleX(1);
          node.scaleY(1);
          const clamped = clampRectToZone(
            node.x() / pxPerMm,
            node.y() / pxPerMm,
            nextW,
            nextH,
            zone,
          );
          onChange({
            xMm: Number(clamped.xMm.toFixed(2)),
            yMm: Number(clamped.yMm.toFixed(2)),
            widthMm: Number(nextW.toFixed(2)),
            heightMm: Number(nextH.toFixed(2)),
            rotationDeg: Number(node.rotation().toFixed(1)),
          });
        }}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          rotateEnabled
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 20 || newBox.height < 20) return oldBox;
            if (
              newBox.x < minX ||
              newBox.y < minY ||
              newBox.x + newBox.width > bleedPx + (zone.xMm + zone.widthMm) * pxPerMm ||
              newBox.y + newBox.height > bleedPx + (zone.yMm + zone.heightMm) * pxPerMm
            ) {
              return oldBox;
            }
            return newBox;
          }}
        />
      )}
    </>
  );
}

function EditableTextNode({
  el,
  pxPerMm,
  zone,
  bleedPx,
  isSelected,
  onSelect,
  onChange,
}: {
  el: DesignerElement;
  pxPerMm: number;
  zone: PrintZone;
  bleedPx: number;
  isSelected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<DesignerElement>) => void;
}) {
  const shapeRef = useRef<Konva.Text | null>(null);
  const trRef = useRef<Konva.Transformer | null>(null);

  useEffect(() => {
    if (isSelected && trRef.current && shapeRef.current) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer()?.batchDraw();
    }
  }, [isSelected]);

  const minX = bleedPx + zone.xMm * pxPerMm;
  const minY = bleedPx + zone.yMm * pxPerMm;

  const fontSizePx = ((el.fontSizePt ?? 16) / PT_PER_MM) * pxPerMm;

  return (
    <>
      <KonvaText
        ref={shapeRef}
        text={el.text ?? "Sample Text"}
        x={el.xMm * pxPerMm}
        y={el.yMm * pxPerMm}
        width={el.widthMm * pxPerMm}
        height={el.heightMm * pxPerMm}
        rotation={el.rotationDeg}
        fontSize={fontSizePx}
        fontFamily={el.fontFamily ?? "Space Grotesk, sans-serif"}
        fill={el.colorHex ?? "#18181B"}
        align={el.align ?? "center"}
        verticalAlign="middle"
        draggable
        dragBoundFunc={(pos) => {
          const rawXMm = (pos.x - bleedPx) / pxPerMm;
          const rawYMm = (pos.y - bleedPx) / pxPerMm;
          const clamped = clampRectToZone(
            rawXMm,
            rawYMm,
            el.widthMm,
            el.heightMm,
            zone,
          );
          return {
            x: bleedPx + clamped.xMm * pxPerMm,
            y: bleedPx + clamped.yMm * pxPerMm,
          };
        }}
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={(e) => {
          const clamped = clampRectToZone(
            e.target.x() / pxPerMm,
            e.target.y() / pxPerMm,
            el.widthMm,
            el.heightMm,
            zone,
          );
          onChange({
            xMm: Number(clamped.xMm.toFixed(2)),
            yMm: Number(clamped.yMm.toFixed(2)),
          });
        }}
        onTransformEnd={() => {
          const node = shapeRef.current;
          if (!node) return;
          const nextW = Math.max(
            10,
            Math.min(zone.widthMm, (node.width() * node.scaleX()) / pxPerMm),
          );
          const nextH = Math.max(
            6,
            Math.min(zone.heightMm, (node.height() * node.scaleY()) / pxPerMm),
          );
          node.scaleX(1);
          node.scaleY(1);
          const clamped = clampRectToZone(
            node.x() / pxPerMm,
            node.y() / pxPerMm,
            nextW,
            nextH,
            zone,
          );
          onChange({
            xMm: Number(clamped.xMm.toFixed(2)),
            yMm: Number(clamped.yMm.toFixed(2)),
            widthMm: Number(nextW.toFixed(2)),
            heightMm: Number(nextH.toFixed(2)),
            rotationDeg: Number(node.rotation().toFixed(1)),
          });
        }}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          rotateEnabled
          boundBoxFunc={(oldBox, newBox) => {
            if (newBox.width < 24 || newBox.height < 16) return oldBox;
            if (
              newBox.x < minX ||
              newBox.y < minY ||
              newBox.x + newBox.width > bleedPx + (zone.xMm + zone.widthMm) * pxPerMm ||
              newBox.y + newBox.height > bleedPx + (zone.yMm + zone.heightMm) * pxPerMm
            ) {
              return oldBox;
            }
            return newBox;
          }}
        />
      )}
    </>
  );
}

const KonvaText = Text;

export function PrintDesignerCanvas({
  widthMm,
  heightMm,
  bleedMm,
  zones,
  elements,
  selectedId,
  zoom = 1,
  onSelect,
  onUpdateElement,
  onRegisterExporter,
}: PrintDesignerCanvasProps) {
  const stageRef = useRef<Konva.Stage | null>(null);
  const totalWidthMm = widthMm + bleedMm * 2;
  const totalHeightMm = heightMm + bleedMm * 2;

  const clampedZoom = Math.min(1.4, Math.max(0.6, zoom));
  const maxStageWidth = Math.round(540 * clampedZoom);
  const maxStageHeight = Math.round(420 * clampedZoom);
  const pxPerMm = Math.min(
    maxStageWidth / totalWidthMm,
    maxStageHeight / totalHeightMm,
  );
  const stageWidth = Math.round(totalWidthMm * pxPerMm);
  const stageHeight = Math.round(totalHeightMm * pxPerMm);
  const bleedPx = bleedMm * pxPerMm;
  const primaryZone = zones[0] ?? {
    id: "main-print",
    label: "Printable Safe Zone",
    xMm: 3,
    yMm: 3,
    widthMm: Math.max(8, widthMm - 6),
    heightMm: Math.max(8, heightMm - 6),
    shape: "rect" as const,
  };

  useEffect(() => {
    onRegisterExporter(() => {
      if (!stageRef.current) return null;
      return stageRef.current.toDataURL({ pixelRatio: 2 });
    });
  }, [onRegisterExporter]);

  return (
    <div className="flex flex-col items-center justify-center py-4">
      <Stage
        ref={stageRef}
        width={stageWidth}
        height={stageHeight}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) {
            onSelect(null);
          }
        }}
        className="rounded-sm bg-white shadow-[0_14px_40px_rgba(15,23,42,0.14)] ring-1 ring-border"
      >
        <Layer>
          <Rect
            x={0}
            y={0}
            width={stageWidth}
            height={stageHeight}
            fill="#FFFFFF"
            listening={false}
          />

          {primaryZone.shape === "circle" ? (
            <>
              <Ellipse
                x={bleedPx + (widthMm * pxPerMm) / 2}
                y={bleedPx + (heightMm * pxPerMm) / 2}
                radiusX={(widthMm * pxPerMm) / 2}
                radiusY={(heightMm * pxPerMm) / 2}
                stroke="#18181B"
                strokeWidth={1.5}
                listening={false}
              />
              {bleedMm > 0 && (
                <Ellipse
                  x={stageWidth / 2}
                  y={stageHeight / 2}
                  radiusX={Math.max(2, stageWidth / 2 - 1)}
                  radiusY={Math.max(2, stageHeight / 2 - 1)}
                  stroke="#3D3BF3"
                  strokeWidth={1}
                  dash={[5, 4]}
                  listening={false}
                />
              )}
              <Ellipse
                x={bleedPx + (primaryZone.xMm + primaryZone.widthMm / 2) * pxPerMm}
                y={bleedPx + (primaryZone.yMm + primaryZone.heightMm / 2) * pxPerMm}
                radiusX={(primaryZone.widthMm * pxPerMm) / 2}
                radiusY={(primaryZone.heightMm * pxPerMm) / 2}
                stroke="#71717A"
                strokeWidth={1}
                dash={[4, 4]}
                listening={false}
              />
            </>
          ) : (
            <>
              <Rect
                x={bleedPx}
                y={bleedPx}
                width={widthMm * pxPerMm}
                height={heightMm * pxPerMm}
                cornerRadius={
                  primaryZone.shape === "rounded"
                    ? getZoneCornerRadiusMm({
                        widthMm,
                        heightMm,
                        shape: "rounded",
                      }) * pxPerMm
                    : 0
                }
                stroke="#18181B"
                strokeWidth={1.5}
                listening={false}
              />

              {bleedMm > 0 && (
                <Rect
                  x={1}
                  y={1}
                  width={stageWidth - 2}
                  height={stageHeight - 2}
                  cornerRadius={
                    primaryZone.shape === "rounded"
                      ? getZoneCornerRadiusMm({
                          widthMm: totalWidthMm,
                          heightMm: totalHeightMm,
                          shape: "rounded",
                        }) * pxPerMm
                      : 0
                  }
                  stroke="#3D3BF3"
                  strokeWidth={1}
                  dash={[5, 4]}
                  listening={false}
                />
              )}

              <Rect
                x={bleedPx + primaryZone.xMm * pxPerMm}
                y={bleedPx + primaryZone.yMm * pxPerMm}
                width={primaryZone.widthMm * pxPerMm}
                height={primaryZone.heightMm * pxPerMm}
                cornerRadius={getZoneCornerRadiusMm(primaryZone) * pxPerMm}
                stroke="#71717A"
                strokeWidth={1}
                dash={[4, 4]}
                listening={false}
              />
            </>
          )}

          <Group
            x={bleedPx}
            y={bleedPx}
            clipFunc={(ctx) => {
              const zx = primaryZone.xMm * pxPerMm;
              const zy = primaryZone.yMm * pxPerMm;
              const zw = primaryZone.widthMm * pxPerMm;
              const zh = primaryZone.heightMm * pxPerMm;
              ctx.beginPath();
              if (primaryZone.shape === "circle") {
                ctx.ellipse(
                  zx + zw / 2,
                  zy + zh / 2,
                  zw / 2,
                  zh / 2,
                  0,
                  0,
                  Math.PI * 2,
                );
              } else if (primaryZone.shape === "rounded") {
                const r = getZoneCornerRadiusMm(primaryZone) * pxPerMm;
                if (typeof ctx.roundRect === "function") {
                  ctx.roundRect(zx, zy, zw, zh, r);
                } else {
                  ctx.rect(zx, zy, zw, zh);
                }
              } else {
                ctx.rect(zx, zy, zw, zh);
              }
              ctx.closePath();
            }}
          >
            {elements.map((el) => {
              const zone = zones.find((z) => z.id === el.zoneId) ?? primaryZone;
              if (el.kind === "image") {
                return (
                  <LoadedImageNode
                    key={el.id}
                    el={el}
                    pxPerMm={pxPerMm}
                    zone={zone}
                    bleedPx={bleedPx}
                    isSelected={el.id === selectedId}
                    onSelect={() => onSelect(el.id)}
                    onChange={(patch) => onUpdateElement(el.id, patch)}
                  />
                );
              }
              return (
                <EditableTextNode
                  key={el.id}
                  el={el}
                  pxPerMm={pxPerMm}
                  zone={zone}
                  bleedPx={bleedPx}
                  isSelected={el.id === selectedId}
                  onSelect={() => onSelect(el.id)}
                  onChange={(patch) => onUpdateElement(el.id, patch)}
                />
              );
            })}
          </Group>
        </Layer>
      </Stage>

      <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-3 rounded-full border border-border/80 bg-card/90 px-4 py-1.5 font-mono text-[11px] text-muted-foreground shadow-2xs backdrop-blur-xs">
        {bleedMm > 0 && (
          <span className="text-primary">--- Bleed (+{bleedMm}mm)</span>
        )}
        <span className="font-medium text-foreground">
          ── Trim ({widthMm}×{heightMm}mm)
        </span>
        <span>
          ---{" "}
          {primaryZone.shape === "circle"
            ? "Circular Safe Zone"
            : primaryZone.shape === "rounded"
              ? "Rounded Safe Zone"
              : "Locked Print Zone"}
        </span>
      </div>
    </div>
  );
}
