import type { AlbumInput } from "./album";
import type { LayoutPlan } from "./packaging";

type Packaging = AlbumInput["packaging"];

/** The printed surface in millimetres, oriented as the photographer sees it. */
export type PhotoFrame = {
  width: number;
  height: number;
  shape: "rectangle" | "disc";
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

// Match the printed faces in components/player.
function surface(packaging: Packaging, role: string, pair: boolean): Size {
  switch (packaging) {
    case "Jewel case":
    case "Double jewel case":
      if (role === "Front") return jewelFront;
      if (role === "Back") return jewelBack;
      if (role === "Inside cover" && !(packaging === "Jewel case" && pair))
        return [123, 121];
      return tray;
    case "Digipak":
      return panel;
    case "Digisleeve":
      return sleeve;
    case "Cardboard sleeve":
      return role === "Insert" ? [124, 124] : sleeve;
    case "Box set":
      if (role === "Front") return [138, 138];
      if (role === "Back") return [134, 134];
      return role === "Insert" ? [129.6, 129.6] : [133, 133];
    case "Other":
      return panel;
  }
}

const guides: Record<string, string> = {
  Front: "Fill the frame with the front artwork. Keep the spine outside.",
  Back: "Line up all four corners of the back print. Keep the track list upright.",
  Tray: "Remove the disc and frame the entire tray, including the hub.",
  "Front tray": "Remove the first disc and frame the front of the swing tray.",
  "Back tray":
    "Turn the swing tray, remove the disc and frame the tray underneath.",
  "Inside cover":
    "Frame the back of the booklet facing the disc. Skip this if you already added it as the last booklet page.",
  "Inside left":
    "Open the package, remove any disc and frame only the left panel.",
  "Inside right":
    "Open the package, remove any disc and frame only the right panel.",
  "Inner right": "Unfold the package and frame the third panel from the left.",
  "Center panel":
    "Unfold both wings and line up the center panel between its two folds.",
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
  plan?: LayoutPlan,
): PhotoFrame {
  if (/^Disc \d+$/.test(role))
    return {
      width: 120,
      height: 120,
      shape: "disc",
      guide:
        "Place the label face up. Match the outer rim and center hole to the circles.",
    };
  if (role === "Slipcase front" || role === "Slipcase back") {
    const [width, height] =
      packaging === "Double jewel case" || packaging === "Jewel case"
        ? [145, 128]
        : packaging === "Digipak" || packaging === "Other"
          ? [143, 135]
          : packaging === "Box set"
            ? [151, 151]
            : [135, 133];
    return {
      width,
      height,
      shape: "rectangle",
      guide: "Remove the outer slipcase and frame its full printed face.",
    };
  }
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
    plan?.notch !== false &&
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
  if (packaging === "Digisleeve" && plan?.notch) {
    const panel = plan.roles.indexOf(role);
    if (plan.places.includes(panel)) {
      const notch = (panel === 0) !== (panel === plan.inner) ? "left" : "right";
      return {
        width,
        height,
        shape: "rectangle",
        notch,
        guide: `Remove the disc. Frame the inside print with its thumb notch on the ${notch}.`,
      };
    }
  }
  const frame: PhotoFrame = {
    width,
    height,
    shape: "rectangle",
    guide: guides[role] ?? "Line up the edges of the artwork with the frame.",
  };
  if (packaging === "Digisleeve" && role === "Inside left")
    frame.guide =
      "Remove the booklet and frame the full printed panel over its left-hand slot.";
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
      (plan
        ? plan.places.some((i) => plan.roles[i] === role)
        : role === "Inside right" || (pair && role === "Inside left")))
  )
    frame.hubX = width / 2;
  return frame;
}
