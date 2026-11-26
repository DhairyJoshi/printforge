"use client";

import { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import {
  Group,
  Image as KonvaImage,
  Layer,
  Rect,
  Stage,
  Text,
  Transformer,
} from "react-konva";
import { PT_PER_MM, type PrintZone } from "@printforge/domain";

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
  colorHex?: string;
  assetPath?: string;
  imageDataUrl?: string;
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
  const maxX = bleedPx + (zone.xMm + zone.widthMm - el.widthMm) * pxPerMm;
  const maxY = bleedPx + (zone.yMm + zone.heightMm - el.heightMm) * pxPerMm;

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
        dragBoundFunc={(pos) => ({
          x: Math.min(Math.max(pos.x, minX), Math.max(minX, maxX)),
          y: Math.min(Math.max(pos.y, minY), Math.max(minY, maxY)),
        })}
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={(e) => {
          const nextXMm = Math.min(
            Math.max(e.target.x() / pxPerMm, zone.xMm),
            zone.xMm + zone.widthMm - el.widthMm,
          );
          const nextYMm = Math.min(
            Math.max(e.target.y() / pxPerMm, zone.yMm),
            zone.yMm + zone.heightMm - el.heightMm,
          );
          onChange({
            xMm: Number(nextXMm.toFixed(2)),
            yMm: Number(nextYMm.toFixed(2)),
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
          const clampedX = Math.min(
            Math.max(node.x() / pxPerMm, zone.xMm),
            zone.xMm + zone.widthMm - nextW,
          );
          const clampedY = Math.min(
            Math.max(node.y() / pxPerMm, zone.yMm),
            zone.yMm + zone.heightMm - nextH,
          );
          onChange({
            xMm: Number(clampedX.toFixed(2)),
            yMm: Number(clampedY.toFixed(2)),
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
  const maxX = bleedPx + (zone.xMm + zone.widthMm - el.widthMm) * pxPerMm;
  const maxY = bleedPx + (zone.yMm + zone.heightMm - el.heightMm) * pxPerMm;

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
        align="center"
        verticalAlign="middle"
        draggable
        dragBoundFunc={(pos) => ({
          x: Math.min(Math.max(pos.x, minX), Math.max(minX, maxX)),
          y: Math.min(Math.max(pos.y, minY), Math.max(minY, maxY)),
        })}
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={(e) => {
          const nextXMm = Math.min(
            Math.max(e.target.x() / pxPerMm, zone.xMm),
            zone.xMm + zone.widthMm - el.widthMm,
          );
          const nextYMm = Math.min(
            Math.max(e.target.y() / pxPerMm, zone.yMm),
            zone.yMm + zone.heightMm - el.heightMm,
          );
          onChange({
            xMm: Number(nextXMm.toFixed(2)),
            yMm: Number(nextYMm.toFixed(2)),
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
          const clampedX = Math.min(
            Math.max(node.x() / pxPerMm, zone.xMm),
            zone.xMm + zone.widthMm - nextW,
          );
          const clampedY = Math.min(
            Math.max(node.y() / pxPerMm, zone.yMm),
            zone.yMm + zone.heightMm - nextH,
          );
          onChange({
            xMm: Number(clampedX.toFixed(2)),
            yMm: Number(clampedY.toFixed(2)),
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

          <Rect
            x={bleedPx}
            y={bleedPx}
            width={widthMm * pxPerMm}
            height={heightMm * pxPerMm}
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
            stroke="#71717A"
            strokeWidth={1}
            dash={[4, 4]}
            listening={false}
          />

          <Group
            x={bleedPx}
            y={bleedPx}
            clipX={primaryZone.xMm * pxPerMm}
            clipY={primaryZone.yMm * pxPerMm}
            clipWidth={primaryZone.widthMm * pxPerMm}
            clipHeight={primaryZone.heightMm * pxPerMm}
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
        <span>--- Locked Print Zone</span>
      </div>
    </div>
  );
}
