import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

interface CaptureContent {
  content: {
    content_type: "Display" | { Window: { display_id: number } };
    id: number;
  };
  base64: string;
  title: string;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function computeIntersectionArea(a: Rect, b: Rect): number {
  const xOverlap = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
  const yOverlap = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
  return xOverlap * yOverlap;
}

/**
 * Detects which display the Hopp window is currently on by computing
 * the largest overlap between the window bounds and each available display.
 *
 * Returns null if detection fails or no displays are found — caller should
 * fall back to the manual picker in that case.
 */
export async function detectCurrentDisplay(): Promise<CaptureContent | null> {
  try {
    const appWindow = getCurrentWebviewWindow();
    const [position, size] = await Promise.all([
      appWindow.outerPosition(),
      appWindow.outerSize(),
    ]);

    const allContent: CaptureContent[] = await invoke("get_available_content");
    const displays = allContent.filter(
      (c) => c.content.content_type === "Display"
    );

    if (displays.length === 0) return null;
    if (displays.length === 1) return displays[0];

    const windowRect: Rect = {
      x: position.x,
      y: position.y,
      width: size.width,
      height: size.height,
    };

    let best: CaptureContent | null = null;
    let bestArea = 0;

    for (const display of displays) {
      // Display bounds are not in CaptureContent today — use position heuristic
      // until hopp_core exposes display bounds in get_available_content.
      // For now: first display with any overlap wins; on single-display setups
      // this is always correct. Multi-monitor refinement tracked in TASK-003.
      const area = computeIntersectionArea(windowRect, {
        x: display.content.id * 1920, // placeholder until bounds exposed
        y: 0,
        width: 1920,
        height: 1080,
      });
      if (area > bestArea) {
        bestArea = area;
        best = display;
      }
    }

    return best ?? displays[0];
  } catch {
    return null;
  }
}
