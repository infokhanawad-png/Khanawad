"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Header from "@/components/Header";
import AdCarousel from "@/components/AdCarousel";
import HowItWorksRoad from "@/components/HowItWorksRoad";
import LoginModal, { AuthMode, AuthRole } from "@/components/LoginModal";
import OrderTrackerModal from "@/components/OrderTrackerModal";
import { apiFetch, clearStoredAuth, getStoredToken } from "@/lib/api";
import { TRANSLATIONS, usePersistedLang } from "@/lib/i18n";
import { AdCampaign, Khanawal, Order, User } from "@/lib/types";

const CITIES = ["Pune", "Mumbai", "Nashik", "Kolhapur", "Nagpur"];

export default function HomePage() {
  const router = useRouter();
  const [lang, setLang] = usePersistedLang("en");
  const [user, setUser] = useState<User | null>(null);
  const [mealFilter, setMealFilter] = useState<"all" | "veg" | "nonveg">("all");
  const [city, setCity] = useState("Pune");
  const [searchQuery, setSearchQuery] = useState("");
  const [radiusKm, setRadiusKm] = useState(3);
  const [sortBy, setSortBy] = useState("recommended");
  const [locationLabel, setLocationLabel] = useState("Kothrud, Pune");

  const [khanawals, setKhanawals] = useState<Khanawal[]>([]);
  const [ads, setAds] = useState<AdCampaign[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [loginOpen, setLoginOpen] = useState(false);
  const [authRole, setAuthRole] = useState<AuthRole>("CUSTOMER");
  const [authMode, setAuthMode] = useState<AuthMode>("LOGIN");
  const [ordersOpen, setOrdersOpen] = useState(false);

  function openAuth(role: AuthRole, mode: AuthMode) {
    setAuthRole(role);
    setAuthMode(mode);
    setLoginOpen(true);
  }
  const [orders, setOrders] = useState<Order[]>([]);
  const [activeOrderId] = useState<string | null>(null);

  const t = TRANSLATIONS[lang];

  const loadKhanawals = useCallback(async () => {
    setLoadingList(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        city,
        type: mealFilter,
        q: searchQuery,
        maxDistance: String(radiusKm),
        sort: sortBy,
      });
      const res = await apiFetch<{ khanawals: Khanawal[]; ads: AdCampaign[] }>(
        `/api/khanawals?${params.toString()}`
      );
      setKhanawals(res.khanawals);
      setAds(res.ads);
    } catch (err) {
      setKhanawals([]);
      setLoadError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to connect to the Khanawal API server."
      );
    } finally {
      setLoadingList(false);
    }
  }, [city, mealFilter, searchQuery, radiusKm, sortBy]);

  const loadMyOrders = useCallback(async () => {
    if (!getStoredToken()) {
      setOrders([]);
      return;
    }
    try {
      const res = await apiFetch<{ orders: Order[] }>("/api/orders/mine");
      setOrders(res.orders);
    } catch {
      // Ignore if token expired
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      apiFetch<{ user: User }>("/api/auth/me")
        .then((res) => {
          setUser(res.user);
          loadMyOrders();
        })
        .catch(() => {
          clearStoredAuth();
        });
    }
  }, [loadMyOrders]);

  useEffect(() => {
    loadKhanawals();
  }, [loadKhanawals]);

  function handleCitySelect(nextCity: string) {
    setCity(nextCity);
    setLocationLabel(nextCity === "Pune" ? "Kothrud, Pune" : nextCity);
  }

  function handleUseLocation() {
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        () => {
          setLocationLabel("Your current location");
          setRadiusKm(5);
        },
        () => {
          setLocationLabel(city === "Pune" ? "Kothrud, Pune" : city);
          alert("Location permission was not available. You can search by city or area instead.");
        }
      );
    }
  }

  function handleLogout() {
    clearStoredAuth();
    setUser(null);
    setOrders([]);
  }

  return (
    <div className="min-h-screen bg-white text-[#202b24]">
      <Header
        lang={lang}
        onChangeLang={setLang}
        user={user}
        orderCount={orders.length}
        onOpenVendor={() => openAuth("VENDOR", "SIGNUP")}
        onOpenLogin={() => openAuth("CUSTOMER", "LOGIN")}
        onOpenOrders={() => {
          loadMyOrders();
          setOrdersOpen(true);
        }}
        onLogout={handleLogout}
      />

      {/* STEP 1: Modern Animated Advertisement Carousel */}
      <AdCarousel
        ads={ads}
        city={city}
        lang={lang}
        mealFilter={mealFilter}
        onSelectKhanawal={(slug) => router.push(`/khanawal/${slug}`)}
        onOpenEnroll={() => openAuth("VENDOR", "SIGNUP")}
      />

      <main className="w-full px-3 sm:px-5">
        {/* STEP 2 & STEP 3: Modern Floating Discovery Dock (Cities + Location Search) */}
        <section
          aria-label="Cities and Location Search"
          className="mt-4 mb-7 rounded-[24px] border border-[#e3e9de] bg-white p-4 sm:p-5 shadow-[0_14px_40px_-14px_rgba(32,43,36,0.09)] space-y-4"
        >
          {/* STEP 2: Cities (Icon + Dropdown on Mobile, Pills on Desktop) */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Mobile City Dropdown */}
            <div className="flex sm:hidden items-center gap-2.5 w-full">
              <span
                className="w-10 h-10 rounded-[12px] bg-[#f0f6ed] text-[#286647] grid place-items-center shrink-0"
                aria-hidden="true"
              >
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-[18px] h-[18px]"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
              </span>
              <div className="relative flex-1">
                <select
                  id="mobile-city-select"
                  aria-label={t.popularCities}
                  value={city}
                  onChange={(e) => handleCitySelect(e.target.value)}
                  className="w-full appearance-none rounded-[14px] border border-[#286647]/35 bg-[#f0f6ed] text-[#286647] font-bold text-[14px] px-4 py-2.5 pr-9 outline-none focus:border-[#286647]"
                >
                  {CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-4 h-4 text-[#286647] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </div>
            </div>

            {/* Desktop City Pills */}
            <div className="hidden sm:flex gap-2 items-center overflow-auto">
              <span className="text-[12px] font-bold uppercase tracking-[1.2px] text-[#738078] whitespace-nowrap mr-1">
                {t.popularCities}
              </span>
              {CITIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => handleCitySelect(c)}
                  className={`rounded-full px-4 py-2 text-[13px] whitespace-nowrap font-semibold cursor-pointer transition ${
                    city === c
                      ? "bg-[#286647] text-white shadow-[0_6px_16px_rgba(40,102,71,0.24)]"
                      : "border border-[#e4e9df] bg-[#fafbf8] text-[#536058] hover:border-[#b7cfb8] hover:bg-white"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* STEP 3: Location Search & Radius */}
          <div className="flex flex-row gap-2 sm:gap-3 items-stretch">
            <label className="flex-1 min-w-0 h-[50px] sm:h-[54px] border border-[#dde3d7] rounded-[15px] flex items-center gap-2 sm:gap-3 px-2.5 sm:px-3 bg-[#f9fbf7] transition focus-within:bg-white focus-within:border-[#286647] focus-within:ring-4 focus-within:ring-[#286647]/10 cursor-text">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] bg-[#e8f1e7] text-[#286647] grid place-items-center shrink-0">
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="w-[17px] h-[17px]"
                  aria-hidden="true"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
              </span>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="border-0 outline-0 w-full min-w-0 bg-transparent text-[14px] sm:text-[15px] text-[#202b24] placeholder:text-[#8f9991]"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={(e) => {
                    e.preventDefault();
                    setSearchQuery("");
                  }}
                  className="w-7 h-7 rounded-full bg-[#eaeee5] hover:bg-[#dce3d5] text-[#55645a] grid place-items-center text-[15px] font-bold shrink-0 cursor-pointer transition"
                >
                  ×
                </button>
              )}
            </label>

            <button
              type="button"
              onClick={handleUseLocation}
              aria-label={t.useLocation.replace(/^◎\s*/, "")}
              title={t.useLocation.replace(/^◎\s*/, "")}
              className="w-[50px] sm:w-auto h-[50px] sm:h-[54px] shrink-0 bg-[#202b24] hover:bg-[#286647] text-white rounded-[15px] sm:px-5 font-semibold text-[13.5px] cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-2 shadow-sm transition"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="w-[18px] h-[18px] shrink-0"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="3" />
                <path d="M12 2v3" />
                <path d="M12 19v3" />
                <path d="M2 12h3" />
                <path d="M19 12h3" />
                <circle cx="12" cy="12" r="7" />
              </svg>
              <span className="hidden sm:inline">{t.useLocation.replace(/^◎\s*/, "")}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-1.5 text-[12.5px] sm:text-[13px] text-[#536058]">
            <div className="flex flex-wrap items-center gap-x-5 sm:gap-x-7 gap-y-3">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap overflow-x-auto">
                <span className="text-[#738078] font-medium whitespace-nowrap">
                  <span className="sm:hidden">Radius:</span>
                  <span className="hidden sm:inline">Search radius in {city}:</span>
                </span>
                {[3, 5, 10].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRadiusKm(r)}
                    className={`px-3 py-1 rounded-full border text-[12px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition ${
                      radiusKm === r
                        ? "border-[#286647] bg-[#e8f1e7] text-[#286647]"
                        : "border-[#e4e9df] bg-[#fafbf8] text-[#536058] hover:border-[#b7cfb8]"
                    }`}
                  >
                    {r} km
                  </button>
                ))}
              </div>

              <span className="hidden sm:block h-5 w-px bg-[#dfe5d9]" aria-hidden="true" />

              <div
                className="inline-flex max-w-full overflow-x-auto gap-1 bg-[#e8ede3] p-1 rounded-full"
                role="group"
                aria-label={t.selectMealType}
              >
                {(
                  [
                    { value: "all", label: t.allMeals },
                    { value: "veg", label: t.veg },
                    { value: "nonveg", label: t.nonVeg },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setMealFilter(option.value)}
                    className={`rounded-full px-3 sm:px-3.5 py-1 text-[12px] sm:text-[13px] font-semibold whitespace-nowrap cursor-pointer transition ${
                      mealFilter === option.value
                        ? "bg-white text-[#286647] shadow-sm"
                        : "bg-transparent text-[#55645a] hover:text-[#202b24]"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <span className="text-[12px] text-[#738078] whitespace-nowrap truncate">
              📍 Active area: <b className="text-[#202b24]">{locationLabel}</b>
            </span>
          </div>
        </section>

        {/* STEP 5: Map & List Showing Places */}
        <div className="flex justify-between items-end pt-[4px] pb-[14px] max-[520px]:items-center max-[520px]:gap-[10px]">
          <div className="min-w-0">
            <h2 className="font-playfair font-bold text-[28px] max-[520px]:text-[22px] m-0">
              {t.resultsHeading}
            </h2>
            <p className="text-[#738078] mt-[4px] mb-0 text-[13px] sm:text-[14px]">
              Showing Khanawals near {locationLabel} · within {radiusKm} km
            </p>
          </div>
          <select
            aria-label="Sort results"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="shrink-0 border border-[#dfe5d9] rounded-full px-3 sm:px-4 py-1.5 sm:py-2 bg-white text-[#536058] text-[12px] sm:text-[13px] font-semibold shadow-xs cursor-pointer"
          >
            <option value="recommended">Recommended</option>
            <option value="nearest">Nearest first</option>
            <option value="top_rated">Top rated</option>
          </select>
        </div>

        {/* Workspace: Illustrative Map + Scrollable List */}
        <section className="grid grid-cols-1 min-[851px]:grid-cols-2 min-[851px]:h-[660px] border border-[#dfe5d9] rounded-[24px] max-[520px]:rounded-[18px] overflow-hidden shadow-[0_20px_55px_-16px_rgba(32,43,36,0.12)] mb-[56px]">
          {/* Map */}
          <div
            className="khanawal-map max-[850px]:h-[360px] max-[520px]:h-[300px]"
            aria-label="Illustrative map of nearby Khanawals"
          >
            <div className="khanawal-road" />
            <div className="khanawal-road r2" />
            <div className="absolute z-[3] left-4 top-4 bg-white/90 backdrop-blur-md border border-white/60 rounded-full px-4 py-2 text-[13px] font-semibold shadow-md">
              ⌖ &nbsp;{locationLabel}
            </div>
            <span className="absolute text-[11px] text-[#8b978d] z-[2] font-semibold top-[22%] left-[24%]">
              {city === "Pune" ? "KOTHRUD" : city.toUpperCase()}
            </span>
            <span className="absolute text-[11px] text-[#8b978d] z-[2] font-semibold top-[68%] right-[18%]">
              {city === "Pune" ? "KARVE NAGAR" : "LOCAL AREA"}
            </span>
            <span className="absolute text-[11px] text-[#8b978d] z-[2] font-semibold top-[44%] left-[58%]">
              {city === "Pune" ? "PAUD ROAD" : "MAIN ROAD"}
            </span>

            <div className="absolute z-[4] left-[53%] top-[49%] w-4 h-4 rounded-full bg-[#3282db] border-4 border-white shadow-[0_0_0_7px_#3282db27]" />
            <span className="absolute z-[3] left-[56%] top-[52%] text-[11px] text-[#3679bd] font-bold">
              You are here
            </span>

            {khanawals.map((k) => {
              const dotColor =
                k.kind === "nonveg"
                  ? "text-[#c75143]"
                  : k.kind === "both"
                  ? "text-[#bd8243]"
                  : "text-[#286647]";
              return (
                <button
                  key={k.id}
                  type="button"
                  onClick={() => router.push(`/khanawal/${k.slug}`)}
                  style={{ left: `${k.mapX}%`, top: `${k.mapY}%` }}
                  className="absolute z-[5] bg-white/95 backdrop-blur-sm border border-[#e5e9e2] rounded-full px-3.5 py-2 max-[520px]:px-2.5 max-[520px]:py-1 max-[520px]:text-[10.5px] shadow-[0_8px_18px_#1d2a2018] text-[12px] font-bold whitespace-nowrap text-[#202b24] transition hover:-translate-y-1 hover:scale-105 hover:shadow-lg cursor-pointer"
                >
                  <span className={`${dotColor} mr-1.5`}>●</span>
                  {k.name} · {k.distanceKm} km
                </button>
              );
            })}

            <div className="absolute z-[3] bottom-[14px] left-[14px] bg-white/90 backdrop-blur-md px-3.5 py-2 rounded-full text-[11px] text-[#6f7a72] shadow-md">
              <b className="text-[#286647]">● Veg</b> &nbsp;{" "}
              <span className="text-[#c75143] font-bold">● Non-Veg</span> &nbsp;{" "}
              <span className="text-[#bd8243] font-bold">● Both</span>
            </div>
          </div>

          {/* List */}
          <div className="overflow-auto p-[18px] max-[520px]:p-[12px] max-[850px]:max-h-[630px] bg-[#fafbf8]">
            <div className="flex justify-between items-center mb-3.5 px-1">
              <strong className="text-[15px]">
                {loadingList
                  ? "Loading kitchens..."
                  : `${khanawals.length} Khanawal${khanawals.length === 1 ? "" : "s"} nearby`}
              </strong>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#e8f1e7] text-[#286647]">
                Live Verified
              </span>
            </div>

            {!loadingList && !loadError && mealFilter === "all" && khanawals.some((k) => k.kind === "both") && (
              <div className="mb-3 rounded-[14px] border border-[#e5d9be] bg-[#fcf8ee] px-3.5 py-2 text-[12px] text-[#7a5418] flex items-center justify-between gap-2">
                <span>
                  <b className="font-bold">Suggested Veg &amp; Non-Veg Mix Areas:</b>{" "}
                  {khanawals
                    .filter((k) => k.kind === "both")
                    .map((k) => `${k.name} (${k.area})`)
                    .join(" · ")}
                </span>
              </div>
            )}

            {!loadingList && loadError ? (
              <div className="rounded-[16px] border border-[#f2c4bf] bg-[#fff5f4] p-4 text-[13.5px] text-[#7c2f27] space-y-2.5">
                <div className="font-bold">Could not load kitchens</div>
                <p className="m-0 text-[#5e3a36]">
                  {loadError} Make sure the backend server is running on port 4000.
                </p>
                <button
                  type="button"
                  onClick={loadKhanawals}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#286647] hover:bg-[#20553a] text-white px-4 py-1.5 text-[12.5px] font-semibold cursor-pointer transition"
                >
                  Retry
                </button>
              </div>
            ) : !loadingList && khanawals.length === 0 ? (
              <p className="text-[#738078] p-3">
                No kitchens found in {city} within {radiusKm} km. Try expanding radius or switching meal type.
              </p>
            ) : (
              khanawals.map((v) => (
                <article
                  key={v.id}
                  onClick={() => router.push(`/khanawal/${v.slug}`)}
                  className="grid grid-cols-[142px_1fr] max-[850px]:grid-cols-[120px_1fr] max-[520px]:grid-cols-[104px_1fr] gap-[14px] max-[520px]:gap-[10px] p-3 max-[520px]:p-2 bg-white border border-[#e5eae0] rounded-[20px] mb-3 transition cursor-pointer hover:border-[#9ec2a5] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-10px_rgba(40,102,71,0.14)]"
                >
                  <div className="h-[148px] max-[850px]:h-[135px] max-[520px]:h-[126px] rounded-[14px] overflow-hidden relative">
                    <img
                      src={v.coverImage}
                      alt={`Home style food at ${v.name}`}
                      className="w-full h-full object-cover"
                    />
                    <span
                      className={`absolute top-2 left-2 rounded-full bg-white/95 backdrop-blur-xs px-2.5 py-1 text-[10px] font-bold shadow-xs ${
                        v.kind === "nonveg"
                          ? "text-[#b9493f]"
                          : v.kind === "both"
                          ? "text-[#9c6318]"
                          : "text-[#286647]"
                      }`}
                    >
                      {v.typeLabel}
                    </span>
                  </div>

                  <div className="min-w-0 flex flex-col">
                    <div className="flex justify-between gap-1 items-start">
                      <div>
                        <h3 className="mt-[1px] mb-1 text-[16px] max-[520px]:text-[14px] font-bold tracking-[-0.25px]">
                          {v.name}
                        </h3>
                        <p className="text-[#738078] text-[12px] mt-0 mb-[9px] max-[520px]:mb-[5px]">
                          {v.area}
                        </p>
                      </div>
                      <span className="text-[#286647] bg-[#f0f6ed] px-2 py-0.5 rounded-full text-[12px] font-bold whitespace-nowrap">
                        ★ {v.rating}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="self-start bg-[#f4f7f0] text-[#5d6f49] rounded-full text-[10px] max-[520px]:text-[9px] px-2.5 py-1 font-bold">
                        ✦ {v.badgeTag}
                      </span>
                      {mealFilter === "all" && v.kind === "both" && (
                        <span className="self-start bg-[#fcf3df] text-[#9c6318] rounded-full text-[10px] max-[520px]:text-[9px] px-2.5 py-1 font-bold">
                          ★ Mix Kitchen Pick
                        </span>
                      )}
                    </div>

                    <div className="flex justify-between items-end mt-auto pt-2">
                      <span className="text-[12px] max-[520px]:text-[11px] text-[#58645d]">
                        {v.distanceKm} km · {v.travelTimeMin} min
                        <br />
                        <b className="text-[#202b24]">{v.priceRange}</b>
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          router.push(`/khanawal/${v.slug}`);
                        }}
                        className="bg-[#286647] hover:bg-[#20553a] text-white rounded-full px-3.5 py-2 max-[520px]:px-2.5 max-[520px]:py-1.5 text-[12px] max-[520px]:text-[11px] font-semibold cursor-pointer transition"
                      >
                        View menu
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </section>

        {/* How It Works — Wavy Road Illustrated Steps */}
        <HowItWorksRoad
          howTitle={t.howTitle}
          howSub={t.howSub}
          step1Title={t.step1Title}
          step1Desc={t.step1Desc}
          step2Title={t.step2Title}
          step2Desc={t.step2Desc}
          step3Title={t.step3Title}
          step3Desc={t.step3Desc}
        />
      </main>

      {/* Footer */}
      <footer className="bg-[#f5f6f0] border-t border-[#e7e9e2] py-8 text-[#788279] text-[13px]">
        <div className="w-full px-3 sm:px-5 flex justify-between gap-5 flex-wrap items-center">
          <span>⌂ &nbsp;Khanawal · Find the comfort of home · No Hotels &amp; No Restaurants</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => openAuth("VENDOR", "SIGNUP")}
              className="text-[#202b24] font-semibold cursor-pointer hover:text-[#286647]"
            >
              Vendor enrollment
            </button>
            <span>·</span>
            <Link href="/vendor" className="text-[#202b24] font-semibold hover:text-[#286647]">
              Vendor Dashboard
            </Link>
            <span>·</span>
            <Link href="/admin" className="text-[#202b24] font-semibold hover:text-[#286647]">
              Admin Panel
            </Link>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <LoginModal
        open={loginOpen}
        lang={lang}
        defaultRole={authRole}
        defaultMode={authMode}
        onClose={() => setLoginOpen(false)}
        onVerified={(verifiedUser) => {
          setUser(verifiedUser);
          setLoginOpen(false);
          loadMyOrders();
        }}
      />

      <OrderTrackerModal
        open={ordersOpen}
        orders={orders}
        activeOrderId={activeOrderId}
        onClose={() => setOrdersOpen(false)}
        onRefreshOrders={loadMyOrders}
      />
    </div>
  );
}
