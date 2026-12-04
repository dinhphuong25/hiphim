"use client";

import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import Episode from "./episode";
import WatchHeader from "../watch/watch-header";
import { Card, CardContent } from "@/components/ui/card";
import { Heart, ShieldAlert, Clock, AlertTriangle, Loader2 } from "lucide-react";
import { updateContinueWatchingStandalone } from "@/hooks/useContinueWatching";
import { addToHistoryStandalone, updateHistoryProgressStandalone, useIsFavorite, toggleFavoriteStandalone } from "@/hooks/useLocalStorage";
import { useUserAuth } from "@/context/user-auth-context";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";
import PlayerErrorBoundary, { PlayerErrorBoundary as PlayerErrorBoundaryNamed } from "@/components/player/player-error-boundary";
import UnreleasedMovieOverlay from "../player/unreleased-movie-overlay";
import { normalizeImageUrl } from "@/lib/image-helper";
import dynamic from "next/dynamic";
import ReportModal from "./report-modal";
import { fetchPrimaryPhimApiClient, hasAnyM3u8Stream, injectM3u8IntoServers } from "@/lib/movie-rescue-client";

const SafePlayerErrorBoundary: any = PlayerErrorBoundary || PlayerErrorBoundaryNamed || (({ children }: any) => <>{children}</>);

const VideoPlayer = dynamic(() => import("../player/video-player"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[240px] aspect-video bg-black flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 border-brand-green/30 border-t-brand-green animate-spin" />
    </div>
  ),
});

const EmbedPlayer = dynamic(() => import("../player/embed-player"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[240px] aspect-video bg-black flex items-center justify-center">
      <div className="w-10 h-10 rounded-full border-2 border-brand-green/30 border-t-brand-green animate-spin" />
    </div>
  ),
});

function extractPlayableM3u8(ep: any, fallbackUrl?: string): string {
  if (ep?.link_m3u8 && ep.link_m3u8.trim() !== "") {
    return ep.link_m3u8.trim();
  }
  const candidates = [ep?.link_embed, fallbackUrl].filter(Boolean) as string[];
  for (const raw of candidates) {
    if (raw.includes(".m3u8")) {
      try {
        const u = new URL(raw);
        const paramUrl = u.searchParams.get("url");
        if (paramUrl && paramUrl.includes(".m3u8")) {
          return paramUrl.trim();
        }
      } catch {}
      if (raw.startsWith("http") && !raw.includes("player.phimapi.com")) {
        return raw.trim();
      }
    }
  }
  return "";
}

interface ResolvedInitialWatch {
  serverIndex: number;
  episodeIndex: number;
  resumeTime: number;
  episodeUrl: string;
  mode: "m3u8" | "embed";
}

function resolveInitialWatchState(
  slug: string,
  serverData: any[],
  defaultMode: "m3u8" | "embed" = "m3u8"
): ResolvedInitialWatch {
  let resolvedServer = 0;
  let resolvedEpisode = 0;
  let resolvedTime = 0;

  if (typeof window !== "undefined" && slug && Array.isArray(serverData) && serverData.length > 0) {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const epParam = urlParams.get("ep") || urlParams.get("episode");
      const svParam = urlParams.get("sv") || urlParams.get("server");
      const tParam = urlParams.get("t") || urlParams.get("time");

      // 1. Resolve Server: if explicit sv query param exists, respect it; otherwise Server 0 is Default
      if (svParam !== null) {
        const parsedSv = parseInt(svParam, 10);
        if (!isNaN(parsedSv) && parsedSv >= 0 && parsedSv < serverData.length) {
          resolvedServer = parsedSv;
        }
      }

      const episodes = serverData[resolvedServer]?.server_data || [];

      // 2. Resolve Episode
      if (epParam) {
        const parsedNum = parseInt(epParam, 10);
        if (!isNaN(parsedNum) && parsedNum > 0) {
          const targetIdx = parsedNum - 1;
          if (targetIdx >= 0 && targetIdx < episodes.length) {
            resolvedEpisode = targetIdx;
          } else {
            const matchedIdx = episodes.findIndex((ep: any) => {
              const numInName = parseInt(ep.name?.match(/\d+/)?.[0] || "-1", 10);
              return numInName === parsedNum;
            });
            if (matchedIdx !== -1) resolvedEpisode = matchedIdx;
          }
        } else {
          const cleanParam = epParam.toLowerCase().replace(/^tap-?/, "").trim();
          const matchedIdx = episodes.findIndex((ep: any) => {
            const s = ep.slug?.toLowerCase() || "";
            const n = ep.name?.toLowerCase() || "";
            return (
              s === epParam.toLowerCase() ||
              n === epParam.toLowerCase() ||
              s === cleanParam ||
              n === cleanParam ||
              s.replace(/^tap-?/, "") === cleanParam
            );
          });
          if (matchedIdx !== -1) resolvedEpisode = matchedIdx;
        }
      } else {
        // No query param in URL: Check localStorage for last watched episode for this movie
        let foundInStorage = false;
        const lastWatchedRaw = localStorage.getItem(`lastWatchedEpisode_${slug}`);
        if (lastWatchedRaw) {
          try {
            const parsed = JSON.parse(lastWatchedRaw);
            if (parsed && typeof parsed.episodeIndex === "number" && parsed.episodeIndex >= 0) {
              const sv0Episodes = serverData[0]?.server_data || [];
              if (parsed.episodeIndex < sv0Episodes.length) {
                resolvedServer = 0;
                resolvedEpisode = parsed.episodeIndex;
                if (parsed.currentTime && parsed.currentTime > 0) {
                  resolvedTime = parsed.currentTime;
                }
                foundInStorage = true;
              } else {
                const sv = typeof parsed.serverIndex === "number" ? parsed.serverIndex : resolvedServer;
                if (sv >= 0 && sv < serverData.length) {
                  resolvedServer = sv;
                }
                const svEpisodes = serverData[resolvedServer]?.server_data || [];
                if (parsed.episodeIndex < svEpisodes.length) {
                  resolvedEpisode = parsed.episodeIndex;
                  if (parsed.currentTime && parsed.currentTime > 0) {
                    resolvedTime = parsed.currentTime;
                  }
                  foundInStorage = true;
                }
              }
            }
          } catch {}
        }

        // Fallback to rpc_history or watchHistory
        if (!foundInStorage) {
          try {
            const histRaw = localStorage.getItem("rpc_history") || localStorage.getItem("watchHistory");
            if (histRaw) {
              const histArr = JSON.parse(histRaw);
              if (Array.isArray(histArr)) {
                const found = histArr.find((h: any) => h.slug === slug);
                if (found && typeof found.episodeIndex === "number" && found.episodeIndex >= 0) {
                  const sv0Episodes = serverData[0]?.server_data || [];
                  if (found.episodeIndex < sv0Episodes.length) {
                    resolvedServer = 0;
                    resolvedEpisode = found.episodeIndex;
                    if (found.currentTime && found.currentTime > 0) {
                      resolvedTime = found.currentTime;
                    }
                    foundInStorage = true;
                  } else {
                    const sv = typeof found.serverIndex === "number" ? found.serverIndex : resolvedServer;
                    if (sv >= 0 && sv < serverData.length) {
                      resolvedServer = sv;
                    }
                    const svEpisodes = serverData[resolvedServer]?.server_data || [];
                    if (found.episodeIndex < svEpisodes.length) {
                      resolvedEpisode = found.episodeIndex;
                      if (found.currentTime && found.currentTime > 0) {
                        resolvedTime = found.currentTime;
                      }
                      foundInStorage = true;
                    }
                  }
                }
              }
            }
          } catch {}
        }

        // Fallback to continue_watching_list
        if (!foundInStorage) {
          try {
            const cwRaw = localStorage.getItem("continue_watching_list");
            if (cwRaw) {
              const cwArr = JSON.parse(cwRaw);
              if (Array.isArray(cwArr)) {
                const found = cwArr.find((h: any) => h.slug === slug);
                if (found && typeof found.episodeIndex === "number" && found.episodeIndex >= 0) {
                  const sv0Episodes = serverData[0]?.server_data || [];
                  if (found.episodeIndex < sv0Episodes.length) {
                    resolvedServer = 0;
                    resolvedEpisode = found.episodeIndex;
                    if (found.currentTime && found.currentTime > 0) {
                      resolvedTime = found.currentTime;
                    }
                  } else {
                    const sv = typeof found.serverIndex === "number" ? found.serverIndex : resolvedServer;
                    if (sv >= 0 && sv < serverData.length) {
                      resolvedServer = sv;
                    }
                    const svEpisodes = serverData[resolvedServer]?.server_data || [];
                    if (found.episodeIndex < svEpisodes.length) {
                      resolvedEpisode = found.episodeIndex;
                      if (found.currentTime && found.currentTime > 0) {
                        resolvedTime = found.currentTime;
                      }
                    }
                  }
                }
              }
            }
          } catch {}
        }
      }

      // 3. Resolve Timestamp / Resume Time
      if (tParam) {
        const parsedTime = parseInt(tParam, 10);
        if (!isNaN(parsedTime) && parsedTime > 0) {
          resolvedTime = parsedTime;
        }
      } else if (resolvedTime <= 0) {
        const progressKey = `watchProgress_${slug}_${resolvedServer}_${resolvedEpisode}`;
        const savedProgress = Number(localStorage.getItem(progressKey) || 0);
        if (Number.isFinite(savedProgress) && savedProgress > 0) {
          resolvedTime = savedProgress;
        }
      }
    } catch (e) {
      console.error("Error resolving initial watch state:", e);
    }
  }

  let targetEpisode =
    serverData?.[resolvedServer]?.server_data?.[resolvedEpisode] ||
    serverData?.[resolvedServer]?.server_data?.[0] ||
    serverData?.[0]?.server_data?.[0];

  let hasM3u8 = Boolean(targetEpisode?.link_m3u8 && targetEpisode.link_m3u8.trim() !== "");
  let hasEmbed = Boolean(targetEpisode?.link_embed && targetEpisode.link_embed.trim() !== "");

  // Priority: ALWAYS prefer server that has m3u8 (Máy chủ Mặc định)
  if (!hasM3u8 && Array.isArray(serverData)) {
    const serverWithM3u8Idx = serverData.findIndex((s: any) =>
      Boolean(s?.server_data?.[resolvedEpisode]?.link_m3u8 || s?.server_data?.[0]?.link_m3u8)
    );
    if (serverWithM3u8Idx !== -1) {
      resolvedServer = serverWithM3u8Idx;
      targetEpisode =
        serverData[resolvedServer]?.server_data?.[resolvedEpisode] ||
        serverData[resolvedServer]?.server_data?.[0];
      hasM3u8 = Boolean(targetEpisode?.link_m3u8 && targetEpisode.link_m3u8.trim() !== "");
      hasEmbed = Boolean(targetEpisode?.link_embed && targetEpisode.link_embed.trim() !== "");
    }
  }

  const resolvedMode: "m3u8" | "embed" = hasM3u8 ? "m3u8" : (hasEmbed ? "embed" : "m3u8");
  const resolvedUrl =
    resolvedMode === "m3u8" && hasM3u8
      ? targetEpisode.link_m3u8
      : (targetEpisode?.link_embed || targetEpisode?.link_m3u8 || "");

  return {
    serverIndex: resolvedServer,
    episodeIndex: resolvedEpisode,
    resumeTime: resolvedTime,
    episodeUrl: resolvedUrl,
    mode: resolvedMode,
  };
}

export default function Description({ movie, serverData: rawServerData }: any) {
  // Sanitize serverData: If primary server (index 0) exists and has episodes, remove any extraneous VIP backup servers
  const serverData = useMemo(() => {
    if (!Array.isArray(rawServerData) || rawServerData.length <= 1) return rawServerData || [];
    const hasPrimaryEpisodes = Array.isArray(rawServerData[0]?.server_data) && rawServerData[0].server_data.length > 0;
    if (hasPrimaryEpisodes) {
      return rawServerData.filter((s: any) => {
        const name = (s?.server_name || "").toLowerCase();
        return !name.includes("vip") && !name.includes("nguonc");
      });
    }
    return rawServerData;
  }, [rawServerData]);

  const defaultMode: 'm3u8' | 'embed' = useMemo(() => {
    const activeServer = serverData[0];
    const firstEp = activeServer?.server_data?.[0];
    if (firstEp && !firstEp.link_m3u8 && firstEp.link_embed) {
      return 'embed';
    }
    return 'm3u8';
  }, [serverData]);

  const initialWatchState = useMemo(() => {
    return resolveInitialWatchState(movie?.slug, serverData, defaultMode);
  }, [movie?.slug, serverData, defaultMode]);

  const [playerMode, setPlayerMode] = useState<'m3u8' | 'embed'>(() => initialWatchState.mode);
  const [currentServerData, setCurrentServerData] = useState<any[]>(() => serverData || []);
  const [newestEpisodeIndices, setNewestEpisodeIndices] = useState<Record<number, boolean>>({});

  const [currentEpisodeIndex, setCurrentEpisodeIndex] = useState<{
    server: number;
    episode: number;
  }>(() => ({ server: initialWatchState.serverIndex, episode: initialWatchState.episodeIndex }));

  const [currentEpisodeUrl, setCurrentEpisodeUrl] = useState<string>(() => initialWatchState.episodeUrl);

  const [resumeTime, setResumeTime] = useState<number>(() => initialWatchState.resumeTime);
  const [isPlayerFullscreen, setIsPlayerFullscreen] = useState(false);
  const [isResolvingPrimary, setIsResolvingPrimary] = useState<boolean>(
    () => !hasAnyM3u8Stream(serverData)
  );
  const resolvedPrimarySlugRef = useRef<string>("");

  useEffect(() => {
    if (Array.isArray(serverData) && serverData.length > 0) {
      setCurrentServerData(serverData);
      const curSv = currentEpisodeIndex?.server || 0;
      const curEp = currentEpisodeIndex?.episode || 0;
      const curEpData = serverData[curSv]?.server_data?.[curEp] || serverData[0]?.server_data?.[0];
      if (curEpData) {
        const hasM3u8 = Boolean(curEpData.link_m3u8 && curEpData.link_m3u8.trim() !== "");
        const hasEmbed = Boolean(curEpData.link_embed && curEpData.link_embed.trim() !== "");
        if (hasM3u8) {
          setCurrentEpisodeUrl(curEpData.link_m3u8);
        } else if (hasEmbed) {
          setCurrentEpisodeUrl(curEpData.link_embed);
        }
      }
    }
  }, [serverData, currentEpisodeIndex?.server, currentEpisodeIndex?.episode]);

  // Client-side rescue for Backup Server (NguonC) when SSR Worker fell back due to rate-limiting:
  // Automatically fetches primary m3u8 streams from phimapi.com directly via client's residential/4G IP
  // so Backup Server uses the exact same custom Default Player UI (<VideoPlayer>).
  useEffect(() => {
    if (!movie?.slug) return;
    if (hasAnyM3u8Stream(currentServerData)) {
      setIsResolvingPrimary(false);
      return;
    }
    if (resolvedPrimarySlugRef.current === movie.slug) return;
    resolvedPrimarySlugRef.current = movie.slug;

    let cancelled = false;
    setIsResolvingPrimary(true);

    fetchPrimaryPhimApiClient(movie.slug, movie.name, movie.origin_name)
      .then((rescued) => {
        if (cancelled) return;
        if (rescued && hasAnyM3u8Stream(rescued.episodes)) {
          const upgradedServers =
            Array.isArray(currentServerData) && currentServerData.length > 0
              ? injectM3u8IntoServers(rescued.episodes, rescued.episodes)
              : rescued.episodes;
          setCurrentServerData(upgradedServers);
          const svIdx = Math.min(
            currentEpisodeIndex?.server || 0,
            Math.max(0, upgradedServers.length - 1)
          );
          const epList = upgradedServers[svIdx]?.server_data || [];
          const epIdx = Math.min(
            currentEpisodeIndex?.episode || 0,
            Math.max(0, epList.length - 1)
          );
          const targetEp = epList[epIdx] || upgradedServers[0]?.server_data?.[0];
          const m3u8 = extractPlayableM3u8(targetEp);
          if (m3u8) {
            setCurrentEpisodeUrl(m3u8);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setIsResolvingPrimary(false);
      });

    return () => {
      cancelled = true;
    };
  }, [movie?.slug, movie?.name, movie?.origin_name, currentServerData, currentEpisodeIndex?.server, currentEpisodeIndex?.episode]);

  // Sync document.title with the active movie name and episode on client-side
  useEffect(() => {
    if (typeof window === "undefined" || !movie?.name) return;
    const rawEp = currentServerData?.[currentEpisodeIndex?.server]?.server_data?.[currentEpisodeIndex?.episode]?.name?.trim();
    let epLabel = "";
    if (rawEp) {
      epLabel = rawEp.toLowerCase().startsWith("tập") ? rawEp : `Tập ${rawEp}`;
    }
    const epSuffix = epLabel ? ` - ${epLabel}` : "";
    document.title = `${movie.name}${epSuffix} - Xem phim HD chất lượng cao | Hi Phim`;
  }, [movie?.name, currentEpisodeIndex?.server, currentEpisodeIndex?.episode, currentServerData]);

  const [completedEpisodes, setCompletedEpisodes] = useState<Record<number, boolean>>({});
  const { user, checkAuthOrPrompt, updateServerData } = useUserAuth();
  const isFav = useIsFavorite(movie?.slug);
  const prefetchedNextRef = useRef<string | null>(null);
  const lastSavedProgressRef = useRef<number>(0);
  const lastSavedDurationRef = useRef<number>(0);
  const initialResolvedRef = useRef<boolean>(false);
  const cloudSyncedRef = useRef<boolean>(false);
  const lastFlushedProgressRef = useRef<number>(0);
  const lastCloudSyncTsRef = useRef<number>(0);

  const userRef = useRef(user);
  const movieRef = useRef(movie);
  const currentEpisodeIndexRef = useRef(currentEpisodeIndex);
  const currentServerDataRef = useRef(currentServerData);
  useEffect(() => {
    userRef.current = user;
    movieRef.current = movie;
    currentEpisodeIndexRef.current = currentEpisodeIndex;
    currentServerDataRef.current = currentServerData;
  }, [user, movie, currentEpisodeIndex, currentServerData]);

  const [renderNow] = useState<number>(() => Date.now());
  const isUserPermanentlyBanned = Boolean(user?.isLocked);
  const isUserTemporarilyBanned = Boolean(user?.bannedUntil && user.bannedUntil > renderNow);
  const isUserBanned = isUserPermanentlyBanned || isUserTemporarilyBanned;

  const [banRemainingTime, setBanRemainingTime] = useState<string>("");

  // Stop video immediately when user gets banned (real-time heartbeat response)
  const prevBannedRef = useRef<boolean>(isUserBanned);
  useEffect(() => {
    if (isUserBanned && !prevBannedRef.current) {
      // Newly banned - stop all videos
      document.querySelectorAll("video").forEach((v) => {
        try { v.pause(); } catch {}
      });
    }
    prevBannedRef.current = isUserBanned;
  }, [isUserBanned]);

  useEffect(() => {
    if (!isUserTemporarilyBanned || !user?.bannedUntil) return;
    const updateCountdown = () => {
      const diff = (user.bannedUntil || 0) - Date.now();
      if (diff <= 0) {
        setBanRemainingTime("Đã hết thời hạn tạm khóa. Vui lòng tải lại trang.");
      } else {
        const totalSec = Math.floor(diff / 1000);
        const d = Math.floor(totalSec / 86400);
        const h = Math.floor((totalSec % 86400) / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const parts = [];
        if (d > 0) parts.push(`${d} ngày`);
        if (h > 0 || d > 0) parts.push(`${h} giờ`);
        if (m > 0 || h > 0 || d > 0) parts.push(`${m} phút`);
        parts.push(`${s} giây`);
        setBanRemainingTime(parts.join(" "));
      }
    };
    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [isUserTemporarilyBanned, user?.bannedUntil]);

  const handleToggleFavorite = useCallback(() => {
    if (!checkAuthOrPrompt("lưu phim yêu thích")) return;
    const updated = toggleFavoriteStandalone({
      slug: movie.slug,
      name: movie.name,
      origin_name: movie.origin_name,
      thumb_url: movie.thumb_url || movie.poster_url || "",
      poster_url: movie.poster_url,
      year: typeof movie.year === "string" ? parseInt(movie.year, 10) : movie.year,
      quality: movie.quality,
      episode_current: movie.episode_current,
      tmdb: movie.tmdb,
      imdb: movie.imdb,
    });

    if (user && updated) {
      updateServerData({ favorites: updated }, { silent: true });
    }

    if (!isFav) {
      toast.success(`Đã thêm "${movie.name}" vào danh sách yêu thích`);
    } else {
      toast.info(`Đã xóa "${movie.name}" khỏi danh sách yêu thích`);
    }
  }, [checkAuthOrPrompt, isFav, movie, updateServerData, user]);

  const [showReportModal, setShowReportModal] = useState(false);

  const favoriteButton = (
    <button
      onClick={handleToggleFavorite}
      className={cn(
        "w-full max-w-[260px] sm:max-w-[280px] mx-auto py-2 px-4 rounded-xl border transition-all duration-200 flex items-center justify-center gap-2 font-bold text-xs active:scale-[0.98] cursor-pointer group shadow-sm",
        isFav
          ? "bg-brand-green/[0.15] border-brand-green/40 text-brand-green hover:bg-brand-green/20"
          : "bg-white/[0.04] hover:bg-white/[0.08] text-white/90 hover:text-white border-white/[0.08] hover:border-white/15"
      )}
      title={isFav ? "Bấm để xóa khỏi danh sách yêu thích" : "Bấm để thêm vào danh sách yêu thích"}
    >
      <Heart
        className={cn(
          "w-3.5 h-3.5 transition-transform group-hover:scale-110 shrink-0",
          isFav
            ? "fill-brand-green text-brand-green"
            : "text-white/60 group-hover:text-brand-green"
        )}
      />
      <span>{isFav ? "Đã Thêm Vào Yêu Thích" : "Thêm Vào Phim Yêu Thích"}</span>
    </button>
  );

  const actionButtons = (
    <div className="w-full flex items-center justify-center gap-2 max-w-[360px] mx-auto">
      {favoriteButton}
      <button
        type="button"
        onClick={() => {
          if (!checkAuthOrPrompt("báo lỗi tập phim")) return;
          setShowReportModal(true);
        }}
        className="py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-white/90 hover:text-amber-400 border border-white/[0.08] hover:border-amber-400/30 flex items-center justify-center gap-1.5 text-xs font-bold transition-all cursor-pointer active:scale-95 shadow-sm shrink-0"
        title="Báo lỗi tập phim này đến quản trị viên"
      >
        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
        <span className="hidden sm:inline">Báo lỗi tập</span>
        <span className="sm:hidden">Báo lỗi</span>
      </button>
    </div>
  );

  const getEpisodeProgressKey = useCallback((serverIndex: number, episodeIndex: number) => {
    return `watchProgress_${movie.slug}_${serverIndex}_${episodeIndex}`;
  }, [movie.slug]);

  const markEpisodeCompleted = useCallback((serverIndex: number, episodeIndex: number) => {
    if (typeof window === "undefined" || !movie?.slug) return;
    localStorage.setItem(`completedEp_${movie.slug}_${serverIndex}_${episodeIndex}`, "true");
    setCompletedEpisodes((prev) => ({ ...prev, [episodeIndex]: true }));
    const key = getEpisodeProgressKey(serverIndex, episodeIndex);
    localStorage.removeItem(key);
  }, [movie?.slug, getEpisodeProgressKey]);

  // Load completed episodes from storage on server change
  useEffect(() => {
    if (typeof window === "undefined" || !movie?.slug || !currentServerData) return;
    const serverIndex = currentEpisodeIndex?.server || 0;
    const episodes = currentServerData[serverIndex]?.server_data || [];
    const completedMap: Record<number, boolean> = {};
    episodes.forEach((_: any, idx: number) => {
      if (localStorage.getItem(`completedEp_${movie.slug}_${serverIndex}_${idx}`) === "true") {
        completedMap[idx] = true;
      }
    });
    setCompletedEpisodes(completedMap);
  }, [movie?.slug, currentServerData, currentEpisodeIndex?.server]);

  const clearEpisodeProgress = useCallback((serverIndex: number, episodeIndex: number) => {
    localStorage.removeItem(getEpisodeProgressKey(serverIndex, episodeIndex));
  }, [getEpisodeProgressKey]);

  const handleSelectEpisode = useCallback((
    link: string,
    serverIndex: number,
    episodeIndex: number
  ) => {
    const epData = currentServerData?.[serverIndex]?.server_data?.[episodeIndex];
    const hasM3u8 = Boolean(epData?.link_m3u8 && epData.link_m3u8.trim() !== "");
    const hasEmbed = Boolean(epData?.link_embed && epData.link_embed.trim() !== "");

    let effectiveUrl = link;
    if (playerMode === "embed" && hasEmbed) {
      effectiveUrl = epData.link_embed;
    } else if (hasM3u8) {
      setPlayerMode('m3u8');
      effectiveUrl = epData.link_m3u8;
    } else if (hasEmbed) {
      setPlayerMode('embed');
      effectiveUrl = epData.link_embed;
    } else {
      const isEmbedLink = !link.includes('.m3u8') || link.includes('embed') || link.includes('streamc') || link.includes('player.phimapi.com');
      setPlayerMode(isEmbedLink ? 'embed' : 'm3u8');
    }

    setCurrentEpisodeUrl(effectiveUrl);
    setCurrentEpisodeIndex({ server: serverIndex, episode: episodeIndex });

    // Look up saved resume time for this specific episode
    const epKey = getEpisodeProgressKey(serverIndex, episodeIndex);
    const savedEpProgress = Number(localStorage.getItem(epKey) || 0);
    const newResumeTime = Number.isFinite(savedEpProgress) && savedEpProgress > 0 ? savedEpProgress : 0;
    setResumeTime(newResumeTime);

    const epName = epData?.name || `Tập ${episodeIndex + 1}`;
    const epSlug = epData?.slug || "";

    // Synchronize browser URL
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set("ep", String(episodeIndex + 1));
        if (newResumeTime > 5) {
          url.searchParams.set("t", String(Math.floor(newResumeTime)));
        } else {
          url.searchParams.delete("t");
        }
        window.history.replaceState(null, "", url.toString());

        // Save last watched episode
        localStorage.setItem(`lastWatchedEpisode_${movie.slug}`, JSON.stringify({
          serverIndex,
          episodeIndex,
          episodeName: epName,
          episodeSlug: epSlug,
          currentTime: newResumeTime,
        }));
      } catch {}
    }

    // Update watch history
    const updated = updateHistoryProgressStandalone(movie.slug, {
      name: movie.name,
      origin_name: movie.origin_name,
      poster_url: movie.poster_url || "",
      thumb_url: movie.thumb_url || "",
      quality: movie.quality,
      year: movie.year,
      tmdb: movie.tmdb,
      imdb: movie.imdb,
      serverIndex,
      episodeIndex,
      episodeName: epName,
      episodeSlug: epSlug,
      currentTime: newResumeTime,
    });
    if (user && Array.isArray(updated) && updated.length > 0) {
      updateServerData({ history: updated }, { silent: true });
    }
  }, [currentServerData, movie, getEpisodeProgressKey, updateServerData, user, playerMode]);

  const handleServerChange = (serverIndex: number) => {
    const epIndex = 0;
    if (currentServerData && currentServerData[serverIndex]?.server_data?.length > 0) {
      const firstEpisode = currentServerData[serverIndex].server_data[0];
      const hasM3u8 = Boolean(firstEpisode?.link_m3u8 && firstEpisode.link_m3u8.trim() !== "");
      const hasEmbed = Boolean(firstEpisode?.link_embed && firstEpisode.link_embed.trim() !== "");

      let targetMode: 'm3u8' | 'embed' = playerMode;
      let targetLink = "";

      if (targetMode === 'm3u8') {
        if (hasM3u8) {
          targetLink = firstEpisode.link_m3u8;
        } else if (hasEmbed) {
          targetMode = 'embed';
          targetLink = firstEpisode.link_embed;
        }
      } else {
        if (hasEmbed) {
          targetLink = firstEpisode.link_embed;
        } else if (hasM3u8) {
          targetMode = 'm3u8';
          targetLink = firstEpisode.link_m3u8;
        }
      }

      setPlayerMode(targetMode);
      if (targetLink) {
        handleSelectEpisode(targetLink, serverIndex, epIndex);
      }
    }
  };

  // Real-time episode check in background for ongoing series
  const lastSyncCheckRef = useRef<number>(0);
  const isSyncingRef = useRef<boolean>(false);

  const isSeriesOngoing = movie?.status === "ongoing" && movie?.type !== "single" && movie?.episode_total !== 1;

  const checkNewEpisodes = useCallback(async () => {
    if (!movie?.slug || isSyncingRef.current || !isSeriesOngoing) return;
    isSyncingRef.current = true;
    try {
      // Direct client fetch to phimapi.com (CORS *) to completely eliminate Cloudflare Worker subrequests
      const res = await fetch(`https://phimapi.com/phim/${movie.slug}`);
      if (!res.ok) return;
      const data = await res.json();
      const freshServers = data?.episodes || [];
      if (Array.isArray(freshServers) && freshServers.length > 0) {
        const curServerIdx = currentEpisodeIndex?.server || 0;
        const currentEpCount = currentServerData[curServerIdx]?.server_data?.length || 0;
        const freshEpCount = freshServers[curServerIdx]?.server_data?.length || 0;

        if (freshEpCount > currentEpCount) {
          setCurrentServerData(freshServers);
          const newIndices: Record<number, boolean> = {};
          for (let i = currentEpCount; i < freshEpCount; i++) {
            newIndices[i] = true;
          }
          setNewestEpisodeIndices(newIndices);

          const newestEp = freshServers[curServerIdx]?.server_data?.[freshEpCount - 1];
          const newEpName = newestEp?.name || `Tập ${freshEpCount}`;
          toast.success(`🎉 Đã có ${newEpName} mới!`, {
            description: "Danh sách tập đã tự động cập nhật.",
            action: {
              label: "Xem ngay",
              onClick: () => {
                const link = (playerMode === 'm3u8' && newestEp?.link_m3u8) ? newestEp.link_m3u8 : (newestEp?.link_embed || newestEp?.link_m3u8);
                if (link) {
                  handleSelectEpisode(link, curServerIdx, freshEpCount - 1);
                }
              },
            },
            duration: 9000,
          });
        }
      }
    } catch {
      // Non-blocking background sync
    } finally {
      isSyncingRef.current = false;
      lastSyncCheckRef.current = Date.now();
    }
  }, [movie?.slug, isSeriesOngoing, currentServerData, currentEpisodeIndex?.server, playerMode, handleSelectEpisode]);

  // Periodic check only for ONGOING series every 30 minutes (eliminates thousands of useless Vercel invocations)
  useEffect(() => {
    if (!isSeriesOngoing) return;

    const SYNC_INTERVAL = 1800_000; // 30 minutes
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        checkNewEpisodes();
      }
    }, SYNC_INTERVAL);

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && Date.now() - lastSyncCheckRef.current > SYNC_INTERVAL) {
        checkNewEpisodes();
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [checkNewEpisodes, isSeriesOngoing]);

  // Client-side synchronization on initial load (URL query or local storage)
  useEffect(() => {
    if (typeof window === "undefined" || !serverData || serverData.length === 0 || !movie?.slug) return;
    if (initialResolvedRef.current) return;
    initialResolvedRef.current = true;

    const resolved = resolveInitialWatchState(movie.slug, serverData, playerMode);
    setCurrentEpisodeIndex({ server: resolved.serverIndex, episode: resolved.episodeIndex });
    if (resolved.episodeUrl) {
      setCurrentEpisodeUrl(resolved.episodeUrl);
    }
    if (resolved.resumeTime > 0) {
      setResumeTime(resolved.resumeTime);
    }

    // Sync URL if missing ep query param
    try {
      const url = new URL(window.location.href);
      let changed = false;
      if (!url.searchParams.has("ep") && resolved.episodeIndex >= 0) {
        url.searchParams.set("ep", String(resolved.episodeIndex + 1));
        changed = true;
      }
      if (!url.searchParams.has("t") && resolved.resumeTime > 5) {
        url.searchParams.set("t", String(Math.floor(resolved.resumeTime)));
        changed = true;
      }
      if (changed) {
        window.history.replaceState(null, "", url.toString());
      }
    } catch {}
  }, [movie?.slug, serverData, playerMode]);

  // Dispatch active movie info for global header & floating bars
  useEffect(() => {
    if (typeof window !== "undefined" && movie?.name) {
      window.dispatchEvent(
        new CustomEvent("active-movie-change", {
          detail: { movieName: movie.name, movieSlug: movie.slug },
        })
      );
    }
  }, [movie?.name, movie?.slug]);

  // Cloud Resume Playback: Synchronize watch progress from Cloudflare D1 / User Account across devices
  useEffect(() => {
    if (typeof window === "undefined" || !user || !movie?.slug || !serverData || cloudSyncedRef.current) return;

    // If the URL explicitly specified both ep and t query params, respect user's explicit deep-link
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has("ep") && urlParams.has("t")) {
      cloudSyncedRef.current = true;
      return;
    }

    const cloudHistory = user.history;
    if (!Array.isArray(cloudHistory) || cloudHistory.length === 0) return;

    const cloudItem = cloudHistory.find((item: any) => item.slug === movie.slug);
    if (!cloudItem) return;

    const epCandidate = typeof cloudItem.episodeIndex === "number" && cloudItem.episodeIndex >= 0 ? cloudItem.episodeIndex : 0;
    const sv0Episodes = serverData[0]?.server_data || [];
    let sv = 0;
    if (epCandidate < sv0Episodes.length) {
      sv = 0;
    } else if (typeof cloudItem.serverIndex === "number" && cloudItem.serverIndex >= 0 && cloudItem.serverIndex < serverData.length) {
      sv = cloudItem.serverIndex;
    }
    const episodes = serverData[sv]?.server_data || [];
    const epIdx = epCandidate < episodes.length ? epCandidate : 0;
    const cloudTime = typeof cloudItem.currentTime === "number" && cloudItem.currentTime > 0
      ? cloudItem.currentTime
      : 0;
    const cloudWatchedAt = Number(cloudItem.watchedAt || cloudItem.timestamp || 0);

    // Compare with local device progress & lastWatchedEpisode
    let localTime = 0;
    let localWatchedAt = 0;
    let localEpIdx = currentEpisodeIndex?.episode ?? 0;
    try {
      const localProgress = Number(localStorage.getItem(`watchProgress_${movie.slug}_${sv}_${epIdx}`) || 0);
      if (Number.isFinite(localProgress) && localProgress > 0) localTime = localProgress;
      const rawLast = localStorage.getItem(`lastWatchedEpisode_${movie.slug}`);
      if (rawLast) {
        const parsedLast = JSON.parse(rawLast);
        localWatchedAt = Number(parsedLast?.watchedAt || 0);
        if (typeof parsedLast?.episodeIndex === "number") {
          localEpIdx = parsedLast.episodeIndex;
        }
      }
    } catch {}

    const isCloudNewerDevice =
      (cloudWatchedAt > 0 && cloudWatchedAt > localWatchedAt + 2000) ||
      (!urlParams.has("ep") && epIdx !== localEpIdx) ||
      !localTime ||
      cloudTime > localTime + 5;

    if (cloudTime > 5 && isCloudNewerDevice) {
      cloudSyncedRef.current = true;
      lastSavedProgressRef.current = Math.floor(cloudTime);
      if (Number(cloudItem.duration) > 0) {
        lastSavedDurationRef.current = Math.floor(Number(cloudItem.duration));
      }
      const targetEp = episodes[epIdx];
      const link = playerMode === "m3u8"
        ? (targetEp?.link_m3u8 || targetEp?.link_embed || "")
        : (targetEp?.link_embed || targetEp?.link_m3u8 || "");

      if (link) {
        setCurrentEpisodeIndex({ server: sv, episode: epIdx });
        setCurrentEpisodeUrl(link);
        setResumeTime(cloudTime);

        try {
          localStorage.setItem(`watchProgress_${movie.slug}_${sv}_${epIdx}`, String(Math.floor(cloudTime)));
          const url = new URL(window.location.href);
          url.searchParams.set("ep", String(epIdx + 1));
          url.searchParams.set("t", String(Math.floor(cloudTime)));
          window.history.replaceState(null, "", url.toString());
        } catch {}

        const totalSec = Math.floor(cloudTime);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        const timeStr = h > 0
          ? `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`
          : `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;

        const rawName = targetEp?.name?.trim() || `${epIdx + 1}`;
        const numMatch = rawName.match(/^tập\s*0*(\d+)$/i) || rawName.match(/^0*(\d+)$/);
        const epLabel = numMatch
          ? `Tập ${numMatch[1]}`
          : rawName.toLowerCase().startsWith("tập")
          ? rawName
          : `Tập ${rawName}`;

        toast.success(`☁️ Xem tiếp ${epLabel} (${timeStr})`, {
          duration: 4500,
        });
      }
    }
  }, [user, movie?.slug, serverData, playerMode]);

  // Immediate flush of latest progress to Cloud on tab switch / window leave / mobile pagehide
  useEffect(() => {
    const flushToCloud = () => {
      const curUser = userRef.current;
      const curMovie = movieRef.current;
      const curEpIdx = currentEpisodeIndexRef.current;
      const curServerData = currentServerDataRef.current;
      if (!curUser || !curMovie?.slug || !curEpIdx || !curServerData) return;

      const curTime = lastSavedProgressRef.current;
      const curDur = lastSavedDurationRef.current;

      // Avoid duplicate flushes if progress hasn't changed by at least 2s
      if (curTime > 5 && Math.abs(curTime - lastFlushedProgressRef.current) >= 2) {
        lastFlushedProgressRef.current = curTime;
        lastCloudSyncTsRef.current = Date.now();
        const { server, episode } = curEpIdx;
        const epData = curServerData[server]?.server_data?.[episode];
        const rawEp = epData?.name || `Tập ${episode + 1}`;
        const epName = rawEp.toLowerCase().startsWith("tập") ? rawEp : `Tập ${rawEp}`;
        const epSlug = epData?.slug || "";

        const updated = updateHistoryProgressStandalone(curMovie.slug, {
          name: curMovie.name,
          origin_name: curMovie.origin_name,
          poster_url: curMovie.poster_url || "",
          thumb_url: curMovie.thumb_url || "",
          quality: curMovie.quality,
          year: curMovie.year,
          tmdb: curMovie.tmdb,
          imdb: curMovie.imdb,
          serverIndex: server,
          episodeIndex: episode,
          episodeName: epName,
          episodeSlug: epSlug,
          currentTime: curTime,
          duration: curDur > 0 ? curDur : undefined,
        });
        if (Array.isArray(updated) && updated.length > 0) {
          updateServerData({ history: updated }, { silent: true, keepalive: true });
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        flushToCloud();
      }
    };

    window.addEventListener("beforeunload", flushToCloud);
    window.addEventListener("pagehide", flushToCloud);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("beforeunload", flushToCloud);
      window.removeEventListener("pagehide", flushToCloud);
      document.removeEventListener("visibilitychange", handleVisibility);
      flushToCloud();
    };
  }, [updateServerData]); // Stable handlers only — never re-runs on user or state change!

  // Save movie to recently watched only for authenticated account
  useEffect(() => {
    if (typeof window === "undefined" || !movie?.slug || !user) return;
    try {
      const serverIdx = currentEpisodeIndex?.server || 0;
      const episodeIdx = currentEpisodeIndex?.episode || 0;
      const currentEp = currentServerData?.[serverIdx]?.server_data?.[episodeIdx];
      const epName = currentEp?.name || movie.episode_current || `Tập ${episodeIdx + 1}`;
      const epSlug = currentEp?.slug || "";

      // Preserve any existing local or cloud progress for this episode so opening /watch never resets progress to 0
      const cloudItem = Array.isArray(user.history)
        ? user.history.find((h: any) => h?.slug === movie.slug)
        : null;
      const isSameCloudEp =
        cloudItem &&
        (cloudItem.episodeIndex === undefined || cloudItem.episodeIndex === episodeIdx);

      let savedLocalEpTime = 0;
      let savedLocalDuration = 0;
      try {
        const epKey = `watchProgress_${movie.slug}_${serverIdx}_${episodeIdx}`;
        savedLocalEpTime = Number(localStorage.getItem(epKey) || 0) || 0;
        const lastRaw = localStorage.getItem(`lastWatchedEpisode_${movie.slug}`);
        if (lastRaw) {
          const parsedLast = JSON.parse(lastRaw);
          if (parsedLast && parsedLast.episodeIndex === episodeIdx) {
            if (Number(parsedLast.currentTime) > savedLocalEpTime) {
              savedLocalEpTime = Number(parsedLast.currentTime);
            }
            if (Number(parsedLast.duration) > 0) {
              savedLocalDuration = Number(parsedLast.duration);
            }
          }
        }
      } catch {}

      const effectiveTime = Math.max(
        resumeTime || 0,
        lastSavedProgressRef.current || 0,
        savedLocalEpTime,
        isSameCloudEp ? Number(cloudItem?.currentTime) || 0 : 0
      );
      const effectiveDuration = Math.max(
        lastSavedDurationRef.current || 0,
        savedLocalDuration,
        isSameCloudEp ? Number(cloudItem?.duration) || 0 : 0
      );

      if (effectiveTime > 0) lastSavedProgressRef.current = effectiveTime;
      if (effectiveDuration > 0) lastSavedDurationRef.current = effectiveDuration;

      const updated = addToHistoryStandalone({
        slug: movie.slug,
        name: movie.name,
        origin_name: movie.origin_name,
        poster_url: movie.poster_url || "",
        thumb_url: movie.thumb_url || "",
        quality: movie.quality,
        year: movie.year,
        episode_current: epName || movie.episode_current,
        episodeIndex: episodeIdx,
        episodeName: epName,
        episodeSlug: epSlug,
        serverIndex: serverIdx,
        tmdb: movie.tmdb,
        imdb: movie.imdb,
        currentTime: effectiveTime,
        duration: effectiveDuration,
      });
      if (Array.isArray(updated) && updated.length > 0) {
        updateServerData({ history: updated }, { silent: true });
      }
    } catch (e) {
      console.error("Failed to add to watch history:", e);
    }
  }, [movie?.slug, user?.id, currentEpisodeIndex?.server, currentEpisodeIndex?.episode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update episode URL on changes while preserving user's selected server mode (Mặc định vs Dự phòng)
  useEffect(() => {
    if (!currentEpisodeIndex || !currentServerData) return;
    const currentEpisode = currentServerData[currentEpisodeIndex.server]?.server_data?.[currentEpisodeIndex.episode];
    if (currentEpisode) {
      const hasM3u8 = Boolean(currentEpisode.link_m3u8 && currentEpisode.link_m3u8.trim() !== "");
      const hasEmbed = Boolean(currentEpisode.link_embed && currentEpisode.link_embed.trim() !== "");

      if (playerMode === 'embed' && hasEmbed) {
        setCurrentEpisodeUrl(currentEpisode.link_embed);
      } else if (hasM3u8) {
        setCurrentEpisodeUrl(currentEpisode.link_m3u8);
      } else if (hasEmbed) {
        if (playerMode !== 'embed') setPlayerMode('embed');
        setCurrentEpisodeUrl(currentEpisode.link_embed);
      }
    }
  }, [playerMode, currentEpisodeIndex, currentServerData]);

  // Resume progress on server/episode change
  useEffect(() => {
    if (typeof window === "undefined" || !currentEpisodeIndex) {
      return;
    }
    const urlParams = new URLSearchParams(window.location.search);
    const urlTime = parseInt(urlParams.get('t') || '');
    if (!isNaN(urlTime) && urlTime > 0) {
      setResumeTime(urlTime);
      return;
    }
    const key = getEpisodeProgressKey(currentEpisodeIndex.server, currentEpisodeIndex.episode);
    const savedProgress = Number(localStorage.getItem(key) || 0);
    setResumeTime(Number.isFinite(savedProgress) ? savedProgress : 0);
  }, [currentEpisodeIndex, playerMode, getEpisodeProgressKey]);

  const handleProgress = useCallback((currentTime: number, duration: number) => {
    if (isUserBanned) return;
    if (!currentEpisodeIndex) return;
    const { server, episode } = currentEpisodeIndex;
    const key = getEpisodeProgressKey(server, episode);

    // Episode is considered completed when watched >= 90% or within last 20 seconds of a video with duration >= 30s
    if (duration >= 30 && (currentTime >= duration * 0.9 || currentTime >= duration - 20)) {
      markEpisodeCompleted(server, episode);
    } else {
      const nowInt = Math.floor(currentTime);
      const durInt = duration > 0 ? Math.floor(duration) : lastSavedDurationRef.current;
      if (durInt > 0) {
        lastSavedDurationRef.current = durInt;
      }
      if (nowInt > 5 && Math.abs(nowInt - lastSavedProgressRef.current) >= 5) {
        lastSavedProgressRef.current = nowInt;
        localStorage.setItem(key, String(nowInt));

        const epData = currentServerData?.[server]?.server_data?.[episode];
        const epName = epData?.name || movie.episode_current || `Tập ${episode + 1}`;
        const epSlug = epData?.slug || "";

        // Save last watched episode with watchedAt timestamp
        localStorage.setItem(
          `lastWatchedEpisode_${movie.slug}`,
          JSON.stringify({
            serverIndex: server,
            episodeIndex: episode,
            episodeName: epName,
            episodeSlug: epSlug,
            currentTime: nowInt,
            duration: durInt,
            watchedAt: Date.now(),
          })
        );

        // Update master continue watching list without triggering unnecessary UI re-renders
        updateContinueWatchingStandalone(user?.id, {
          slug: movie.slug,
          name: movie.name,
          poster_url: movie.poster_url,
          thumb_url: movie.thumb_url,
          serverIndex: server,
          episodeIndex: episode,
          episodeName: epName,
          currentTime: nowInt,
          duration: durInt,
        });

        // Also update watch history with current episode and timestamp!
        const updated = updateHistoryProgressStandalone(movie.slug, {
          name: movie.name,
          origin_name: movie.origin_name,
          poster_url: movie.poster_url || "",
          thumb_url: movie.thumb_url || "",
          quality: movie.quality,
          year: movie.year,
          tmdb: movie.tmdb,
          imdb: movie.imdb,
          serverIndex: server,
          episodeIndex: episode,
          episodeName: epName,
          episodeSlug: epSlug,
          currentTime: nowInt,
          duration: durInt,
        });

        // Reliable wall-clock throttled sync to Cloudflare D1 every 12s for real-time multi-device resume
        const nowTs = Date.now();
        if (user && Array.isArray(updated) && nowTs - lastCloudSyncTsRef.current >= 12_000) {
          lastCloudSyncTsRef.current = nowTs;
          lastFlushedProgressRef.current = nowInt;
          updateServerData({ history: updated }, { silent: true, keepalive: true });
        }
      }
    }

    // Background Prefetch next episode at 70% duration
    if (duration > 0 && currentTime > duration * 0.7 && currentServerData && currentEpisodeIndex) {
      const nextEp = currentServerData[server]?.server_data?.[episode + 1];
      if (nextEp?.link_m3u8 && prefetchedNextRef.current !== nextEp.link_m3u8) {
        prefetchedNextRef.current = nextEp.link_m3u8;
        fetch(nextEp.link_m3u8, { mode: 'no-cors' }).catch(() => {});
      }
    }
  }, [currentEpisodeIndex, playerMode, getEpisodeProgressKey, markEpisodeCompleted, updateServerData, movie, currentServerData, user, isUserBanned]);

  const handleNextEpisode = useCallback(() => {
    if (!currentServerData || !currentEpisodeIndex) return;
    clearEpisodeProgress(currentEpisodeIndex.server, currentEpisodeIndex.episode);
    const { server, episode } = currentEpisodeIndex;
    const currentServer = currentServerData[server];
    if (!currentServer) return;
    let nextEpisodeIndex = episode + 1;
    let nextServerIndex = server;
    if (nextEpisodeIndex >= currentServer.server_data.length) {
      nextServerIndex = server + 1;
      nextEpisodeIndex = 0;
      if (nextServerIndex >= currentServerData.length) return;
    }
    const nextServer = currentServerData[nextServerIndex];
    if (!nextServer || !nextServer.server_data) return;
    const nextEpisode = nextServer.server_data[nextEpisodeIndex];
    if (nextEpisode) {
      const hasM3u8 = Boolean(nextEpisode.link_m3u8 && nextEpisode.link_m3u8.trim() !== "");
      const hasEmbed = Boolean(nextEpisode.link_embed && nextEpisode.link_embed.trim() !== "");
      const link = playerMode === 'm3u8' 
        ? (hasM3u8 ? nextEpisode.link_m3u8 : nextEpisode.link_embed)
        : (hasEmbed ? nextEpisode.link_embed : nextEpisode.link_m3u8);
      if (link) {
        handleSelectEpisode(link, nextServerIndex, nextEpisodeIndex);
        toast.info(`Đã chuyển sang ${nextEpisode.name}`);
      }
    }
  }, [currentServerData, currentEpisodeIndex, clearEpisodeProgress, playerMode, handleSelectEpisode]);

  const handlePrevEpisode = useCallback(() => {
    if (!currentServerData || !currentEpisodeIndex) return;
    const { server, episode } = currentEpisodeIndex;
    if (episode > 0) {
      const prevEpisode = currentServerData[server]?.server_data?.[episode - 1];
      if (prevEpisode) {
        const hasM3u8 = Boolean(prevEpisode.link_m3u8 && prevEpisode.link_m3u8.trim() !== "");
        const hasEmbed = Boolean(prevEpisode.link_embed && prevEpisode.link_embed.trim() !== "");
        const link = playerMode === 'm3u8'
          ? (hasM3u8 ? prevEpisode.link_m3u8 : prevEpisode.link_embed)
          : (hasEmbed ? prevEpisode.link_embed : prevEpisode.link_m3u8);
        if (link) {
          handleSelectEpisode(link, server, episode - 1);
          toast.info(`Đã chuyển sang ${prevEpisode.name}`);
        }
      }
    } else if (server > 0) {
      const prevServer = currentServerData[server - 1];
      if (prevServer?.server_data?.length > 0) {
        const lastIdx = prevServer.server_data.length - 1;
        const prevEpisode = prevServer.server_data[lastIdx];
        if (prevEpisode) {
          const hasM3u8 = Boolean(prevEpisode.link_m3u8 && prevEpisode.link_m3u8.trim() !== "");
          const hasEmbed = Boolean(prevEpisode.link_embed && prevEpisode.link_embed.trim() !== "");
          const link = playerMode === 'm3u8'
            ? (hasM3u8 ? prevEpisode.link_m3u8 : prevEpisode.link_embed)
            : (hasEmbed ? prevEpisode.link_embed : prevEpisode.link_m3u8);
          if (link) {
            handleSelectEpisode(link, server - 1, lastIdx);
            toast.info(`Đã chuyển sang ${prevEpisode.name}`);
          }
        }
      }
    }
  }, [currentServerData, currentEpisodeIndex, playerMode, handleSelectEpisode]);

  // Global hotkeys for N (Next) and P (Prev)
  useEffect(() => {
    const handleGlobalHotkeys = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "n" || e.key === "N") {
        e.preventDefault();
        handleNextEpisode();
      } else if (e.key === "p" || e.key === "P") {
        e.preventDefault();
        handlePrevEpisode();
      }
    };
    window.addEventListener("keydown", handleGlobalHotkeys);
    return () => window.removeEventListener("keydown", handleGlobalHotkeys);
  }, [handleNextEpisode, handlePrevEpisode]);

  const hasNextEpisode = () => {
    if (!currentServerData || !currentEpisodeIndex) return false;
    const { server, episode } = currentEpisodeIndex;
    const currentServer = currentServerData[server];
    if (!currentServer || !currentServer.server_data) return false;
    
    if (episode + 1 < currentServer.server_data.length) return true;
    if (server + 1 < currentServerData.length && currentServerData[server + 1]?.server_data?.length > 0) return true;
    return false;
  };

  const hasPrevEpisode = () => {
    if (!currentServerData || !currentEpisodeIndex) return false;
    const { server, episode } = currentEpisodeIndex;
    if (episode > 0) return true;
    if (server > 0 && currentServerData[server - 1]?.server_data?.length > 0) return true;
    return false;
  };

  const handleSwitchToM3u8 = useCallback(() => {
    setPlayerMode('m3u8');
    if (currentEpisodeIndex && currentServerData) {
      let targetServer = currentEpisodeIndex.server;
      let targetEp = currentServerData[targetServer]?.server_data?.[currentEpisodeIndex.episode];
      if (!targetEp?.link_m3u8 && currentServerData[0]?.server_data?.[currentEpisodeIndex.episode]?.link_m3u8) {
        targetServer = 0;
        targetEp = currentServerData[0]?.server_data?.[currentEpisodeIndex.episode];
        setCurrentEpisodeIndex({ server: 0, episode: currentEpisodeIndex.episode });
      }
      if (targetEp?.link_m3u8) setCurrentEpisodeUrl(targetEp.link_m3u8);
    }
    toast.info("Đã chuyển sang Máy chủ Mặc định (HLS)");
  }, [currentEpisodeIndex, currentServerData]);

  const handleSwitchToEmbed = useCallback(() => {
    setPlayerMode('embed');
    if (currentEpisodeIndex && currentServerData) {
      const currentEpisode = currentServerData[currentEpisodeIndex.server]?.server_data?.[currentEpisodeIndex.episode];
      if (currentEpisode?.link_embed) setCurrentEpisodeUrl(currentEpisode.link_embed);
    }
    toast.info("Đã chuyển sang Máy chủ Dự phòng");
  }, [currentEpisodeIndex, currentServerData]);

  const handleEnded = useCallback(() => {
    if (currentEpisodeIndex) {
      markEpisodeCompleted(currentEpisodeIndex.server, currentEpisodeIndex.episode);
    }
  }, [currentEpisodeIndex, markEpisodeCompleted]);

  const isTrailerStatus = Boolean(
    movie?.episode_current?.toLowerCase().includes("trailer") ||
    movie?.status === "trailer" ||
    movie?.episode_current?.toLowerCase().includes("sắp chiếu")
  );

  const hasPlayableStream = Boolean(
    currentEpisodeUrl && currentEpisodeUrl.trim() !== ""
  );

  // Unreleased when either it's explicitly a trailer/upcoming movie OR there is no stream available
  const isUnreleasedMovie = isTrailerStatus || !hasPlayableStream;

  const rawEpName =
    currentEpisodeIndex &&
    currentServerData?.[currentEpisodeIndex.server]?.server_data?.[currentEpisodeIndex.episode]?.name;

  const currentEpName = rawEpName?.trim()
    ? rawEpName
    : (isTrailerStatus ? "Trailer" : "");

  if (!movie || !movie.slug) return null;

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-6 z-10 relative">
      
      {/* Standalone Cinema Header */}
      {!isPlayerFullscreen && (
        <WatchHeader
          movieName={movie.name}
          movieSlug={movie.slug}
          currentEpName={currentEpName}
          currentTime={lastSavedProgressRef.current || resumeTime || 0}
          episodeIndex={currentEpisodeIndex?.episode ?? 0}
        />
      )}

      {/* 2-Column Cinema Layout */}
      <div className="flex flex-col lg:flex-row gap-4 lg:gap-8 items-start w-full max-w-[1600px] mx-auto pt-1 sm:pt-2">
        
        {/* Left Primary Stage: Video Player — sticky on desktop */}
        <div className="flex-1 w-full min-w-0 flex flex-col gap-4 sm:gap-6 lg:sticky lg:top-[60px]">
          
          {/* Video Player Container */}
          <div className={cn("relative group/player w-full", isPlayerFullscreen && "static z-[99999]")}>
            <Card className={cn(
              "border border-white/10 w-full rounded-2xl lg:rounded-3xl bg-black relative shadow-none",
              isPlayerFullscreen 
                ? "z-[99999] overflow-visible border-0 rounded-none static aspect-auto" 
                : "overflow-hidden z-10",
              isUserBanned ? "min-h-[430px] sm:min-h-[500px]" : isUnreleasedMovie ? "min-h-[380px] sm:min-h-[480px] aspect-video" : "aspect-video"
            )}>
              <CardContent className={cn("p-0 h-full w-full", isPlayerFullscreen && "static")}>
                {isUserBanned ? (
                  <div className="w-full min-h-[430px] sm:min-h-[500px] flex flex-col items-center justify-center p-5 sm:p-10 text-center bg-[#160d0d] border border-red-500/20 select-none">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-[#2a1515] border border-red-500/30 flex items-center justify-center text-red-400 mb-4">
                      <ShieldAlert className="w-8 h-8 sm:w-10 sm:h-10" />
                    </div>
                    <h3 className="text-lg sm:text-2xl font-black text-white mb-3 tracking-tight leading-tight">
                      {isUserPermanentlyBanned ? "Tài Khoản Đang Bị Khóa Vĩnh Viễn" : "Tạm Khóa Quyền Xem Phim"}
                    </h3>
                    <div className="max-w-md w-full mb-4 bg-[#241313] border border-red-500/25 px-4 py-3 rounded-lg text-center">
                      <p className="text-xs sm:text-sm text-red-100 leading-relaxed">
                        <span className="font-bold text-red-400">Lý do: </span>
                        {user?.banReason || "Vi phạm quy định sử dụng hoặc điều khoản của website."}
                      </p>
                    </div>
                    {isUserTemporarilyBanned && user?.bannedUntil && (
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs sm:text-sm text-amber-200 bg-[#2b2413] border border-amber-500/25 px-4 py-3 rounded-lg mb-4 w-full max-w-md">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>Mở khóa lúc: <strong>{new Date(user.bannedUntil).toLocaleString("vi-VN")}</strong></span>
                        {banRemainingTime && (
                          <span className="text-amber-400 font-mono font-bold bg-black/50 px-2 py-0.5 rounded border border-amber-500/30">
                            {banRemainingTime}
                          </span>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-white/60 max-w-sm mb-5 leading-relaxed">
                      Bạn tạm thời không thể tiếp tục phát video. Vui lòng liên hệ Quản trị viên nếu cần hỗ trợ.
                    </p>
                    <Link
                      href="/"
                      className="px-6 py-2.5 rounded-lg bg-[#302020] hover:bg-[#3b2727] text-white text-xs sm:text-sm font-bold transition-colors border border-white/15"
                    >
                      Quay Về Trang Chủ
                    </Link>
                  </div>
                ) : isUnreleasedMovie && !isResolvingPrimary ? (
                  <UnreleasedMovieOverlay
                    movie={movie}
                    isFavorite={isFav}
                    onToggleFavorite={handleToggleFavorite}
                  />
                ) : (() => {
                  const activeEpObj =
                    currentServerData?.[currentEpisodeIndex?.server || 0]?.server_data?.[
                      currentEpisodeIndex?.episode || 0
                    ];
                  const playableM3u8Url = extractPlayableM3u8(activeEpObj, currentEpisodeUrl);
                  const posterImg = normalizeImageUrl(movie.thumb_url || movie.poster_url);

                  if (isResolvingPrimary && !playableM3u8Url) {
                    return (
                      <div className="relative w-full h-full aspect-video bg-black flex flex-col items-center justify-center overflow-hidden select-none">
                        {posterImg && (
                          <img
                            src={posterImg}
                            alt={movie.name || "Movie Poster"}
                            className="w-full h-full object-cover filter blur-md scale-105 opacity-30 pointer-events-none absolute inset-0"
                          />
                        )}
                        <div className="absolute top-3.5 right-4 z-20 text-[11px] sm:text-xs font-black tracking-widest text-white/50 uppercase font-mono">
                          HIPHIM<span className="text-brand-green">.</span>
                        </div>
                        <div className="relative z-10 flex flex-col items-center justify-center">
                          <Loader2 className="w-11 h-11 sm:w-12 sm:h-12 text-brand-green animate-spin mb-3" />
                          <p className="text-white/90 text-sm font-bold tracking-wide">
                            Đang tải video...
                          </p>
                        </div>
                      </div>
                    );
                  }

                  // Priority #1: If stream has playable m3u8 and not in embed mode, use Hi Phim Cinema VideoPlayer
                  if (playerMode !== 'embed' && playableM3u8Url) {
                    return (
                      <SafePlayerErrorBoundary
                        onReset={() => {
                          setPlayerMode('m3u8');
                          const ep = currentServerData?.[currentEpisodeIndex?.server || 0]?.server_data?.[currentEpisodeIndex?.episode || 0];
                          const m3u8 = extractPlayableM3u8(ep);
                          if (m3u8) setCurrentEpisodeUrl(m3u8);
                        }}
                        onSwitchToEmbed={handleSwitchToEmbed}
                      >
                        <VideoPlayer
                          key={`${playerMode}-${currentEpisodeIndex?.server}-${currentEpisodeIndex?.episode}-${playableM3u8Url}`}
                          videoUrl={playableM3u8Url}
                          autoplay={true}
                          poster={posterImg}
                          initialTime={resumeTime}
                          movieName={movie.name}
                          episodeName={activeEpObj?.name}
                          movieSlug={movie.slug}
                          onProgress={handleProgress}
                          hasNextEpisode={hasNextEpisode()}
                          onNextEpisode={handleNextEpisode}
                          onEnded={handleEnded}
                          onFullscreenChange={setIsPlayerFullscreen}
                          hasAlternativeServer={Boolean(currentServerData && currentServerData.length > 1)}
                          onSwitchToEmbed={handleSwitchToEmbed}
                          onError={() => {
                            if (currentServerData && currentServerData.length > 1) {
                              const nextServer = ((currentEpisodeIndex?.server || 0) + 1) % currentServerData.length;
                              if (nextServer !== (currentEpisodeIndex?.server || 0)) {
                                setCurrentEpisodeIndex({ server: nextServer, episode: currentEpisodeIndex?.episode || 0 });
                                toast.info(`Đang chuyển sang ${currentServerData[nextServer]?.server_name || "Máy chủ Dự phòng"}...`);
                              }
                            }
                          }}
                          onReportError={() => setShowReportModal(true)}
                        />
                      </SafePlayerErrorBoundary>
                    );
                  }

                  // Priority #2: Pure third-party embed links without direct m3u8 (e.g. NguonC embedded players)
                  return (
                    <EmbedPlayer
                      videoUrl={
                        activeEpObj?.link_embed || currentEpisodeUrl
                      }
                      poster={posterImg}
                      onReportError={() => setShowReportModal(true)}
                      movieName={movie.name}
                      episodeName={activeEpObj?.name}
                      serverName={
                        currentServerData?.[currentEpisodeIndex?.server || 0]?.server_name || "Máy chủ Dự phòng"
                      }
                      hasAlternativeServer={Boolean(playableM3u8Url) || (currentServerData && currentServerData.length > 1)}
                      onSwitchToM3u8={handleSwitchToM3u8}
                      hasNextEpisode={hasNextEpisode()}
                      onNextEpisode={handleNextEpisode}
                      onEnded={handleEnded}
                      onFullscreenChange={setIsPlayerFullscreen}
                    />
                  );
                })()}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Responsive Episode List & Server Selector (Below player on mobile, Right Sidebar on desktop) */}
        <div className="flex w-full lg:w-[380px] 2xl:w-[420px] shrink-0 flex-col gap-4">
          <Episode
            serverData={currentServerData}
            currentServerIndex={currentEpisodeIndex?.server || 0}
            currentEpisodeIndex={currentEpisodeIndex?.episode || 0}
            onSelectEpisode={handleSelectEpisode}
            onServerChange={handleServerChange}
            thumb_url={movie.thumb_url}
            playerMode={playerMode}
            onPlayerModeChange={(mode) => setPlayerMode(mode)}
            movieSlug={movie.slug}
            completedEpisodes={completedEpisodes}
            newestEpisodeIndices={newestEpisodeIndices}
          >
            {actionButtons}
          </Episode>
        </div>

      </div>

      {/* Broken Episode Report Modal */}
      <ReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        movieSlug={movie.slug}
        movieName={movie.name}
        episodeName={currentEpName}
        serverName={currentServerData?.[currentEpisodeIndex?.server || 0]?.server_name}
      />
    </div>
  );
}
