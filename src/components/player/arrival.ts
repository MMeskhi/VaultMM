"use client";

import { type CSSProperties, createContext } from "react";
import type { PublicAlbum } from "@/db/catalog";

export type Lift = {
  album: PublicAlbum;
  jewel: boolean;
  print: HTMLCanvasElement | null;
  placement: (stage: DOMRect) => CSSProperties;
};

export const ShelfLift = createContext<{
  begin: (lift: Lift) => void;
  lifting: boolean;
} | null>(null);

export const ViewerReady = createContext<{
  arrived: (canvas: HTMLCanvasElement | null) => void;
  landed: boolean;
} | null>(null);
