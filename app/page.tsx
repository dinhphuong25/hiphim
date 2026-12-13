// ISR: trang chủ được cache tĩnh 300s (5 phút), tiết kiệm CPU và băng thông Origin
export const revalidate = 300;

import type { Metadata } from "next";
import MovieListClient from "@/components/movie/movie-list-client";
import HomeClient from "@/components/home-client";

import {
  getCachedCategories,
  getCachedCountries,
  getCachedFeaturedMovies,
  getCachedNewUpdates,
  getCachedTopicMovies,
  getCachedFilteredMovies,
  slimHomeCardMovie,
} from "@/lib/data";
import ReactDOM from "react-dom";
import { getMovieImageCandidates } from "@/lib/image-helper";

type HomeProps = {
  searchParams: Promise<{
    index?: string | number;
    category?: string;
    topic?: string;
    typeList?: string;
    sortField?: string;
    sortType?: string;
    sortLang?: string;
    country?: string;
    year?: string;
    limit?: string;
  }>;
};

const TOPICS = [
  { name: "Chương Trình Truyền Hình", slug: "phim-bo" },
  { name: "Phim Điện Ảnh", slug: "phim-le" },
  { name: "Phim Hoạt Hình", slug: "hoat-hinh" },
];

export const metadata: Metadata = {
  title: "Hi Phim - Xem Phim Online HD Miễn Phí Mới Nhất 2026",
  description:
    "Hi Phim - Trang xem phim online HD miễn phí hàng đầu. Kho 50,000+ phim bộ, phim lẻ, anime vietsub mới nhất 2026. Tốc độ nhanh, không quảng cáo.",
  keywords: [
    "hi phim",
    "hiphim",
    "xem phim online",
    "phim HD miễn phí",
    "phim mới nhất",
    "phim bộ hay",
    "anime vietsub",
    "phim Hàn Quốc",
    "phim hành động",
  ],
  openGraph: {
    title: "Hi Phim - Xem Phim Online HD Vietsub Miễn Phí",
    description:
      "Kho 50,000+ phim bộ, phim lẻ chiếu rạp, anime vietsub mới nhất 2026. Tốc độ cao, chuẩn Full HD/4K, cập nhật liên tục hàng ngày.",
    url: "https://hiphim.one",
    siteName: "Hi Phim",
    type: "website",
    locale: "vi_VN",
    images: [
      {
        url: "/og-image.jpg",
        width: 1200,
        height: 630,
        alt: "Hi Phim - Xem Phim Online HD Vietsub Miễn Phí",
      },
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Hi Phim - Xem Phim Online HD Vietsub Miễn Phí",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Hi Phim - Xem Phim Online HD Vietsub Miễn Phí",
    description:
      "Kho 50,000+ phim bộ, phim lẻ chiếu rạp, anime vietsub mới nhất 2026. Tốc độ cao, chuẩn Full HD/4K, cập nhật liên tục hàng ngày.",
    images: ["/og-image.jpg"],
  },
};


export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const index = Number(params.index) || 1;
  const category = params.category;
  const topic = params.topic;
  const typeList = params.typeList || (params as any).typelist;
  const hasFilters = Boolean(typeList || category || topic || params.country || params.year);

  let categories: any[] = [];
  let countries: any[] = [];

  // Only fetch home page data when no filters active
  let initialMovies: any[] = [];
  let featuredMovies: any[] = [];
  let topicsWithMovies: any[] = [];

  // When filters active, pre-hydrate movies on server so user NEVER sees an empty loading screen
  let initialFilteredMovies: any[] = [];
  let initialPageInfo: any = null;

  if (hasFilters) {
    // Only fetch filter taxonomy when user is actually on a filtered view
    const [cats, ctrys, filterData] = await Promise.all([
      getCachedCategories().catch(() => []),
      getCachedCountries().catch(() => []),
      getCachedFilteredMovies({
        typeList,
        category,
        topic,
        country: params.country,
        year: params.year,
        page: index,
        sortField: params.sortField,
        sortType: params.sortType,
        sortLang: params.sortLang,
        limit: Number(params.limit) || 20,
      }),
    ]);
    categories = cats;
    countries = ctrys;
    initialFilteredMovies = filterData.items;
    initialPageInfo = filterData.pagination;
  } else {
    // Single parallel wave — zero waterfall, zero unused taxonomy fetches
    const [newUpdates, featuredList, ...topicMoviesList] = await Promise.all([
      getCachedNewUpdates(),
      getCachedFeaturedMovies(),
      getCachedTopicMovies("phim-bo", 6),
      getCachedTopicMovies("phim-le", 12),
      getCachedTopicMovies("hoat-hinh", 12),
    ]);

    // Slice & slim homepage RSC payloads to exact rendered counts (cuts HTML/RSC bytes dramatically)
    initialMovies = (newUpdates || []).slice(0, 12).map(slimHomeCardMovie);
    featuredMovies = (featuredList || []).slice(0, 7);
    const topicLimits = [5, 12, 12];
    topicsWithMovies = TOPICS.map((t, idx) => ({
      ...t,
      movies: (topicMoviesList[idx] || []).slice(0, topicLimits[idx]).map(slimHomeCardMovie),
    }));

    // Align hero #1 ordering with HomeClient and preload the exact optimized LCP backdrop
    const heroCandidates = [...featuredMovies, ...initialMovies].filter(
      (m) => m?.thumb_url || m?.poster_url
    );
    const spiderIdx = heroCandidates.findIndex(
      (m: any) =>
        m?.slug === "nguoi-nhen-khoi-dau-moi" ||
        m?.name?.toLowerCase().includes("người nhện: khởi đầu mới")
    );
    const firstHero = spiderIdx >= 0 ? heroCandidates[spiderIdx] : heroCandidates[0];
    if (firstHero) {
      const candidates = getMovieImageCandidates(firstHero, "backdrop", { optimize: true });
      if (candidates && candidates[0]) {
        ReactDOM.preload(candidates[0], { as: "image", fetchPriority: "high" });
      }
    }
  }

  return (
    <>
      {hasFilters ? (
        <div className="w-full px-3.5 sm:px-6 lg:px-6 xl:px-8 pb-20 pt-16 sm:pt-20">
          <MovieListClient
            index={index}
            category={category}
            topic={topic}
            typeList={typeList}
            categories={categories as any[]}
            countries={countries as any[]}
            initialMovies={initialFilteredMovies}
            initialPageInfo={initialPageInfo}
          />
        </div>
      ) : (
        <HomeClient
          initialMovies={initialMovies}
          initialTopicsWithMovies={topicsWithMovies}
          topics={TOPICS}
          featuredMovies={featuredMovies}
        />
      )}
    </>
  );
}
