import { fireEvent, render, screen, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Playback } from "@open-lms/types";
import { VideoPlayer } from "@/components/player/video-player";

describe("Branded CrackNCode VideoPlayer & Dynamic Watermark", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders CrackNCode branding, prev/next nav, progress, dynamic watermark, and never exposes raw video URLs", () => {
    HTMLMediaElement.prototype.load = vi.fn();
    Object.defineProperty(HTMLMediaElement.prototype, "textTracks", {
      configurable: true,
      get: () => ({ addEventListener: vi.fn(), removeEventListener: vi.fn(), length: 0 }),
    });
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const source: Playback = {
      provider: "DRM",
      url: "https://secret-origin.example.com/private-lesson-991/master.m3u8",
      posterUrl: null,
      watermark: "CNC-8F1A2B3C · ar***@crackncode.com",
      resumeAt: 42,
      expiresAt: null,
      sessionId: "vps_01TEST",
      playbackToken: "tok_123",
      drm: {
        enabled: true,
        systems: ["WIDEVINE", "FAIRPLAY"],
        licenseProxyUrl: "/api/learn/drm/license",
        fairplayCertificateUrl: null,
      },
      watermarkPolicy: {
        enabled: true,
        logoUrl: null,
        opacity: 0.4,
        intervalSeconds: 18,
        size: "MD",
        showLogo: true,
        studentIdLabel: "CNC-8F1A2B3C",
        maskedEmail: "ar***@crackncode.com",
        showTimestamp: true,
        text: "CNC-8F1A2B3C · ar***@crackncode.com",
      },
    };

    const { container } = render(
      <VideoPlayer
        source={source}
        title="Binary Search Deep Dive"
        lessonNav={{
          courseTitle: "DSA Bootcamp",
          progressPercent: 67,
          completed: false,
          hasPrev: true,
          hasNext: true,
          onPrev,
          onNext,
        }}
      />,
    );

    const player = screen.getByTestId("video-player");
    expect(player.textContent).toContain("CrackNCode");
    expect(player.textContent).toContain("Binary Search Deep Dive");
    expect(player.textContent).toContain("DRM Protected");
    expect(player.textContent).toContain("Course 67%");

    const watermark = screen.getByTestId("dynamic-watermark");
    expect(player.contains(watermark)).toBe(true);
    expect(watermark.textContent).toContain("CNC-8F1A2B3C");
    expect(watermark.textContent).toContain("ar***@crackncode.com");
    expect(watermark.textContent).toContain("UTC");

    // Never display raw source URL or Copy Link UI in student DOM
    expect(container.textContent).not.toContain("secret-origin.example.com");
    expect(container.textContent?.toLowerCase()).not.toContain("copy link");

    fireEvent.click(screen.getByRole("button", { name: "Prev" }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("wraps YouTube Unlisted embeds with custom CrackNCode controls and preserves watermark inside player container", () => {
    vi.useFakeTimers();
    const ytSource: Playback = {
      provider: "YOUTUBE",
      embedUrl: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0",
      resumeAt: 15,
      watermark: "CNC-9988AABB",
      expiresAt: null,
      watermarkPolicy: {
        enabled: true,
        logoUrl: null,
        opacity: 0.35,
        intervalSeconds: 16,
        size: "MD",
        showLogo: true,
        studentIdLabel: "CNC-9988AABB",
        maskedEmail: null,
        showTimestamp: false,
        text: "CNC-9988AABB",
      },
    };

    const { container } = render(
      <VideoPlayer
        source={ytSource}
        title="Recursion Fundamentals"
        lessonNav={{ progressPercent: 25, hasPrev: false, hasNext: true, onNext: vi.fn() }}
      />,
    );

    const player = screen.getByTestId("video-player");
    const wm = screen.getByTestId("dynamic-watermark");
    expect(player.contains(wm)).toBe(true);
    expect(wm.textContent).toContain("CNC-9988AABB");
    expect(container.textContent).not.toContain("dQw4w9WgXcQ");
    expect(container.querySelectorAll('a[href*="youtube.com"]').length).toBe(0);

    const initialLeft = wm.style.left;
    const initialTop = wm.style.top;

    // Advance timer across watermark movement interval (15-25s)
    act(() => {
      vi.advanceTimersByTime(26_000);
    });

    const moved = wm.style.left !== initialLeft || wm.style.top !== initialTop;
    expect(moved).toBe(true);
  });
});
