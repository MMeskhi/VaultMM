import type * as THREE from "three";
import type { AlbumInput } from "@/catalog/album";
import type { LayoutPlan } from "@/catalog/packaging";

export const actions = {
  "Jewel case": ["Open case", "Close case"],
  "Double jewel case": ["Open case", "Close case"],
  Digipak: ["Unfold", "Fold up"],
  Digisleeve: ["Unfold", "Fold up"],
  "Cardboard sleeve": ["Slide out", "Slide back"],
  "Box set": ["Lift lid", "Replace lid"],
  Other: ["Open folio", "Close folio"],
} satisfies Record<AlbumInput["packaging"], [string, string]>;

export type Parts = {
  packaging: AlbumInput["packaging"];
  maps: Map<string, THREE.Texture>;
  grain?: THREE.DataTexture;
  title: string;
  artist: string;
  pair: boolean;
  plan?: LayoutPlan;
  binding?: number;
  count: number;
};

// Millimetres. Each seat's origin is the centre of a disc, label towards +Z.
export type Structure = {
  root: THREE.Group;
  seats: THREE.Group[];
  pose: (open: number, hover: number, turn: number) => void;
  width: number;
  height?: number;
  clearance?: number;
  swing?: boolean;
  slide?: THREE.Vector3[];
};
