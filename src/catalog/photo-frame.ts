import type { AlbumInput } from "./album";

type Packaging = AlbumInput["packaging"];

/** The printed surface in millimetres, oriented as the photographer sees it. */
export type PhotoFrame = {
  width: number;
  height: number;
  shape: "rectangle" | "disc" | "spine" | "pocket";
  notch?: "left" | "right";
  hubX?: number;
  guide: string;
};

type Size = [width: number, height: number];
const jewelFront: Size = [122, 121];
const jewelBack: Size = [138, 122];
const tray: Size = [125.7, 122.7];
const panel: Size = [135, 128];
const sleeve: Size = [132, 130];

// Match the printed faces in components/player. Two discs share a special
// layout. Larger sets use the standard layout with a disc selector.
function surface(packaging: Packaging, role: string, pair: boolean): Size {
  switch (packaging) {
    case "Jewel case":
    case "Double jewel case":
      if (role === "Front") return jewelFront;
      if (role === "Back") return jewelBack;
      if (role === "Spine")
        return [122, packaging === "Double jewel case" ? 15.6 : 8.6];
      if (role === "Inside cover" && !(packaging === "Jewel case" && pair))
        return [123, 121];
      return tray;
    case "Digipak":
      return role === "Spine" ? [128, pair ? 13 : 9] : panel;
    case "Digisleeve":
      if (role === "Spine") return [130, 7];
      return role === "Pocket" ? [132, 57] : sleeve;
    case "Cardboard sleeve":
      if (role === "Spine") return [130, pair ? 2.9 : 3.6];
      return role === "Insert" ? [124, 124] : sleeve;
    case "Box set":
      if (role === "Spine") return [136, 20];
      if (role === "Front") return [138, 138];
      if (role === "Back") return [134, 134];
      return role === "Insert" ? [129.6, 129.6] : [133, 133];
    case "Other":
      return role === "Spine" ? [128, pair ? 11 : 7] : panel;
  }
}

const guides: Record<string, string> = {
  Front: "Fill the frame with the front artwork. Keep the spine outside.",
  Back: "Line up all four corners of the back print. Keep the track list upright.",
  Spine:
    "Turn the spine so the text reads left to right. Fit both ends in the strip.",
  Tray: "Remove the disc and frame the entire tray, including the hub.",
  "Front tray": "Remove the first disc and frame the front of the swing tray.",
  "Back tray":
    "Turn the swing tray, remove the disc and frame the tray underneath.",
  "Inside cover":
    "Open the lid flat and frame the print on the inside of the lid.",
  "Inside left":
    "Open the package, remove any disc and frame only the left panel.",
  "Inside right":
    "Open the package, remove any disc and frame only the right panel.",
  "Center panel":
    "Unfold both wings and line up the center panel between its two folds.",
  Pocket:
    "Remove the disc. Fit the pocket flap to the frame with its notch at the top.",
  Insert: "Lay the loose insert flat and line up its four corners.",
  "Box interior":
    "Remove the contents and frame the floor of the box inside the rim.",
  Interior:
    "Open the cover flat. Frame one inside panel with the disc removed.",
};

export function photoFrame(
  packaging: Packaging,
  role: string,
  count: number,
): PhotoFrame {
  if (/^Disc \d+$/.test(role))
    return {
      width: 120,
      height: 120,
      shape: "disc",
      guide:
        "Place the label face up. Match the outer rim and center hole to the circles.",
    };
  if (role === "Booklet")
    return {
      width: 120,
      height: 120,
      shape: "rectangle",
      guide: "Flatten the booklet and frame one upright page at a time.",
    };
  const pair = count === 2;
  const [width, height] = surface(packaging, role, pair);
  if (
    packaging === "Cardboard sleeve" &&
    (role === "Front" || role === "Back")
  ) {
    const notch = role === "Front" || pair ? "right" : "left";
    return {
      width,
      height,
      shape: "rectangle",
      notch,
      guide: `Line up the ${role.toLowerCase()} of the sleeve with the thumb notch on the ${notch}.`,
    };
  }
  const frame: PhotoFrame = {
    width,
    height,
    shape:
      role === "Spine" ? "spine" : role === "Pocket" ? "pocket" : "rectangle",
    guide: guides[role] ?? "Line up the edges of the artwork with the frame.",
  };
  if (packaging === "Box set" && role === "Front")
    frame.guide = "Frame the square print on the lid, keeping the rim outside.";
  if (
    ["Tray", "Front tray", "Back tray"].includes(role) ||
    (packaging === "Jewel case" && pair && role === "Inside cover")
  ) {
    // On the jewel tray the spindle is 1 mm left of the print centre.
    frame.hubX = width / 2 - 1;
    if (role === "Inside cover")
      frame.guide =
        "Remove the left disc and align the hub with the center ring.";
  }
  if (
    role === "Box interior" ||
    (packaging === "Digipak" &&
      (role === "Inside right" || (pair && role === "Inside left")))
  )
    frame.hubX = width / 2;
  return frame;
}
