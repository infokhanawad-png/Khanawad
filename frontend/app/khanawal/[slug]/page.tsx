"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Header from "@/components/Header";
import KitchenMediaCarousel from "@/components/KitchenMediaCarousel";
import LoginModal, { AuthMode, AuthRole } from "@/components/LoginModal";
import OrderTrackerModal from "@/components/OrderTrackerModal";
import { apiFetch, clearStoredAuth, getStoredToken } from "@/lib/api";
import { usePersistedLang } from "@/lib/i18n";
import { Khanawal, Order, User } from "@/lib/types";

const EMOJI_OPTIONS = [
  { key: "BAD", emoji: "😞", label: "Bad" },
  { key: "GOOD", emoji: "🙂", label: "Good" },
  { key: "VERY_GOOD", emoji: "🤩", label: "Very Good" },
] as const;

function KhanawalProfileContent() {
  const params = useParams<{ slug: string }>();
  const slug = params?.slug;

  const [lang, setLang] = usePersistedLang("en");
  const [user, setUser] = useState<User | null>(null);
  const [detail, setDetail] = useState<Khanawal | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [basket, setBasket] = useState<Record<string, number>>({});
  const [arrivalWindow, setArrivalWindow] = useState("In 30 minutes");
  const [customizationNote, setCustomizationNote] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState("");

  // Review form
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [emojiSentiment, setEmojiSentiment] = useState<"BAD" | "GOOD" | "VERY_GOOD">("VERY_GOOD");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewTags, setReviewTags] = useState("Homely, Fresh");
  const [reviewVideoUrl, setReviewVideoUrl] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // Modals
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
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ khanawal: Khanawal }>(`/api/khanawals/${slug}`);
      setDetail(res.khanawal);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load Khanawal details.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const loadMyOrders = useCallback(async () => {
    if (!getStoredToken()) {
      setOrders([]);
      return;
    }
    try {
      const res = await apiFetch<{ orders: Order[] }>("/api/orders/mine");
      setOrders(res.orders);
    } catch {
      // Ignore expired token
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      apiFetch<{ user: User }>("/api/auth/me")
        .then((res) => {
          setUser(res.user);
          loadMyOrders();
        })
        .catch(() => clearStoredAuth());
    }
  }, [loadMyOrders]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, user?.id]);

  function adjustQty(menuItemId: string, delta: number) {
    setBasket((prev) => {
      const next = (prev[menuItemId] || 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[menuItemId];
        return copy;
      }
      return { ...prev, [menuItemId]: next };
    });
  }

  const totalItems = Object.values(basket).reduce((a, b) => a + b, 0);
  const totalAmount =
    detail?.menuItems.reduce((sum, item) => sum + (basket[item.id] || 0) * item.price, 0) || 0;

  async function submitAdvanceOrder() {
    if (!detail) return;
    if (totalItems === 0) {
      setOrderError("Please add at least one menu item from Today’s menu.");
      return;
    }
    if (!user) {
      openAuth("CUSTOMER", "LOGIN");
      return;
    }
    setOrderError("");
    setSubmittingOrder(true);
    try {
      const items = Object.entries(basket).map(([menuItemId, quantity]) => ({
        menuItemId,
        quantity,
      }));
      const res = await apiFetch<{ order: Order }>("/api/orders", {
        method: "POST",
        body: JSON.stringify({
          khanawalId: detail.id,
          arrivalWindow,
          customizationNote,
          orderChannel: "ADVANCE_WEB",
          items,
        }),
      });
      await loadMyOrders();
      setActiveOrderId(res.order.id);
      setOrdersOpen(true);
      setBasket({});
    } catch (err: unknown) {
      setOrderError(err instanceof Error ? err.message : "Could not send request.");
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail || !reviewComment.trim()) return;
    setSubmittingReview(true);
    try {
      await apiFetch("/api/reviews", {
        method: "POST",
        body: JSON.stringify({
          khanawalId: detail.id,
          emojiSentiment,
          rating: emojiSentiment === "VERY_GOOD" ? 5 : emojiSentiment === "GOOD" ? 4 : 2,
          comment: reviewComment,
          tags: reviewTags
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          videoUrl: reviewVideoUrl.trim() || undefined,
        }),
      });
      setReviewComment("");
      setReviewVideoUrl("");
      setShowReviewForm(false);
      await loadDetail();
    } finally {
      setSubmittingReview(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#fbfcf9] text-[#202b24]">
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
        onLogout={() => {
          clearStoredAuth();
          setUser(null);
          setOrders([]);
        }}
      />

      <main className="max-w-[1240px] mx-auto px-7 max-[520px]:px-4 py-7">
        <div className="mb-5">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#286647] hover:underline"
          >
            ← Back to nearby Khanawals
          </Link>
        </div>

        {loading ? (
          <div className="p-12 text-center bg-white border border-[#e7e9e2] rounded-[22px] text-[#738078]">
            Loading Khanawal profile...
          </div>
        ) : error || !detail ? (
          <div className="p-12 text-center bg-white border border-[#e7e9e2] rounded-[22px]">
            <h2 className="font-playfair font-bold text-[26px] m-0">Khanawal not found</h2>
            <p className="text-[#738078] mt-2 mb-5">{error || "This kitchen may not be active."}</p>
            <Link
              href="/"
              className="inline-block bg-[#286647] text-white px-5 py-2.5 rounded-[11px] font-bold text-[13px]"
            >
              Browse nearby kitchens
            </Link>
          </div>
        ) : (
          <div className="space-y-8">
            {/* Hero Profile Card */}
            <section className="bg-white border border-[#e7e9e2] rounded-[24px] overflow-hidden shadow-[0_16px_45px_#25382a12]">
              <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
                <KitchenMediaCarousel
                  name={detail.name}
                  typeLabel={detail.typeLabel}
                  kind={detail.kind}
                  coverImage={detail.coverImage}
                  photosJson={detail.photosJson}
                  reviews={detail.reviews}
                />

                <div className="p-6 sm:p-8 flex flex-col justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-2">
                      <span className="text-[#286647] text-[12px] font-bold tracking-[1.6px] uppercase">
                        {detail.area} · {detail.distanceKm} km away ({detail.travelTimeMin} min)
                      </span>
                    </div>
                    <h1 className="font-playfair font-bold text-[34px] sm:text-[42px] leading-[1.1] m-0">
                      {detail.name}
                    </h1>

                    <div className="flex flex-wrap items-center gap-2.5 mt-3">
                      <span className="text-[14px] font-bold text-[#202b24]">
                        ★ {detail.rating}{" "}
                        <span className="font-normal text-[#738078]">
                          ({detail.reviewCount} reviews)
                        </span>
                      </span>
                      <span className="bg-[#f2f5ec] text-[#687a4c] rounded-full text-[11px] px-3 py-1 font-bold">
                        ✦ {detail.badgeTag}
                      </span>
                      <span className="bg-[#e8f1e7] text-[#286647] rounded-full text-[11px] px-3 py-1 font-bold">
                        Dine-In Only
                      </span>
                    </div>

                    <p className="text-[#69766e] text-[15px] leading-[1.6] mt-3 mb-3">
                      {detail.description}
                    </p>

                    <div className="text-[13px] text-[#536058] space-y-1">
                      <div>
                        <b className="text-[#202b24]">Serving Hours:</b> {detail.hours}
                      </div>
                      <div>
                        <b className="text-[#202b24]">Typical Price:</b> {detail.priceRange}
                      </div>
                    </div>

                    {detail.todaysSpecial && (
                      <div className="mt-3 bg-[#f8f8f1] border border-[#e7e9e2] rounded-[12px] px-3.5 py-2.5 text-[13px]">
                        <span className="text-[#286647] font-bold">🍲 Today’s Special:</span>{" "}
                        {detail.todaysSpecial}
                      </div>
                    )}
                  </div>

                  {/* Contact, Direct Call & OTP-gated full address */}
                  <div className="mt-5 pt-4 border-t border-[#e7e9e2] flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[13px]">
                      <div className="font-semibold text-[#202b24]">{detail.address}</div>
                      <a
                        href={`tel:${detail.phone.replace(/\s+/g, "")}`}
                        className="inline-flex items-center gap-1.5 text-[#286647] font-semibold mt-1 hover:underline"
                      >
                        📞 {detail.phone}
                      </a>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {detail.isCallOrderEnabled && (
                        <a
                          href={`tel:${detail.phone.replace(/\s+/g, "")}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#286647]/30 bg-[#f0f6ed] hover:bg-[#e3efe0] text-[#286647] font-bold text-[13px] transition"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.1"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="w-4 h-4"
                            aria-hidden="true"
                          >
                            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                          </svg>
                          <span>Call for advance order</span>
                        </a>
                      )}

                      <a
                        href={
                          detail.googleMapsUrl ||
                          `https://maps.google.com/?q=${encodeURIComponent(`${detail.name} ${detail.area}`)}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="px-4 py-2.5 rounded-full bg-[#286647] hover:bg-[#20553a] text-white font-semibold text-[13px] transition"
                      >
                        Direct visit · Directions ↗
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Menu + Reviews + Sticky Advance Request Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] gap-7 items-start">
              <div className="space-y-6">
                {/* Today's Menu */}
                <section className="bg-white border border-[#e7e9e2] rounded-[22px] p-6">
                  <div className="flex justify-between items-center mb-3">
                    <div>
                      <h2 className="font-playfair font-bold text-[26px] m-0">Today’s menu</h2>
                      <p className="text-[13px] text-[#738078] m-0 mt-0.5">
                        Freshly prepared in small batches · Dine in at the Khanawal
                      </p>
                    </div>
                  </div>

                  <div>
                    {detail.menuItems.map((item) => {
                      const qty = basket[item.id] || 0;
                      return (
                        <div
                          key={item.id}
                          className="flex items-center gap-3.5 border-t border-[#e7e9e2] py-3.5"
                        >
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-16 h-16 rounded-[12px] object-cover shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <b className="text-[15px]">{item.name}</b>
                              {item.isSpecial && (
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#e8f1e7] text-[#286647] font-bold">
                                  Today’s Special
                                </span>
                              )}
                            </div>
                            <div className="text-[13px] text-[#738078] mt-0.5">
                              {item.category} · <b className="text-[#202b24]">₹{item.price}</b>
                            </div>
                          </div>

                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => adjustQty(item.id, 1)}
                              className="border border-[#b7cfb8] bg-white text-[#286647] rounded-[9px] px-4 py-2 font-bold text-[13px] cursor-pointer hover:bg-[#f0f6ed]"
                            >
                              Add +
                            </button>
                          ) : (
                            <div className="inline-flex items-center gap-2.5 bg-[#286647] text-white rounded-[9px] px-2.5 py-1.5 text-[13px] font-bold">
                              <button
                                type="button"
                                onClick={() => adjustQty(item.id, -1)}
                                className="px-1.5 cursor-pointer"
                              >
                                −
                              </button>
                              <span>{qty}</span>
                              <button
                                type="button"
                                onClick={() => adjustQty(item.id, 1)}
                                className="px-1.5 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Diner Feedback, Emoji Ratings & Review Videos */}
                <section className="bg-white border border-[#e7e9e2] rounded-[22px] p-6">
                  <div className="flex items-center justify-between flex-wrap gap-3 mb-4">
                    <div>
                      <h2 className="font-playfair font-bold text-[24px] m-0">
                        Diner feedback &amp; review videos
                      </h2>
                      {detail.emojiCounts && (
                        <div className="flex flex-wrap items-center gap-4 text-[13px] text-[#536058] mt-1.5">
                          <span>🤩 Very Good: {detail.emojiCounts.VERY_GOOD}</span>
                          <span>🙂 Good: {detail.emojiCounts.GOOD}</span>
                          <span>😞 Bad: {detail.emojiCounts.BAD}</span>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowReviewForm((v) => !v)}
                      className="px-3.5 py-2 rounded-[10px] border border-[#b7cfb8] text-[13px] font-semibold text-[#286647] hover:bg-[#f0f6ed] cursor-pointer"
                    >
                      {showReviewForm ? "Cancel" : "+ Share emoji feedback"}
                    </button>
                  </div>

                  {showReviewForm && (
                    <form
                      onSubmit={handleReviewSubmit}
                      className="p-4 rounded-[16px] bg-[#f8f8f1] border border-[#e7e9e2] mb-4 space-y-3"
                    >
                      <div className="text-[13px] font-semibold">
                        How was your meal? (Emoji feedback)
                      </div>
                      <div className="flex gap-2">
                        {EMOJI_OPTIONS.map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => setEmojiSentiment(opt.key)}
                            className={`flex-1 py-2 px-3 rounded-[10px] border text-[13px] font-semibold cursor-pointer ${
                              emojiSentiment === opt.key
                                ? "border-[#286647] bg-[#e8f1e7] text-[#286647]"
                                : "border-[#e7e9e2] bg-white text-[#536058]"
                            }`}
                          >
                            {opt.emoji} {opt.label}
                          </button>
                        ))}
                      </div>
                      <input
                        required
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder="Write a short honest review of the homely meal..."
                        className="w-full p-2.5 border border-[#e7e9e2] rounded-[10px] bg-white text-[13px]"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          value={reviewTags}
                          onChange={(e) => setReviewTags(e.target.value)}
                          placeholder="Tags (e.g. Homely, Hygienic)"
                          className="w-full p-2.5 border border-[#e7e9e2] rounded-[10px] bg-white text-[12px]"
                        />
                        <input
                          value={reviewVideoUrl}
                          onChange={(e) => setReviewVideoUrl(e.target.value)}
                          placeholder="Optional review video URL (.mp4)"
                          className="w-full p-2.5 border border-[#e7e9e2] rounded-[10px] bg-white text-[12px]"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submittingReview}
                        className="bg-[#286647] text-white rounded-[9px] px-4 py-2 text-[13px] font-bold cursor-pointer"
                      >
                        {submittingReview ? "Posting..." : "Submit feedback"}
                      </button>
                    </form>
                  )}

                  <div className="space-y-3">
                    {detail.reviews.length === 0 ? (
                      <p className="text-[14px] text-[#738078]">
                        No reviews yet. Be the first diner to share feedback!
                      </p>
                    ) : (
                      detail.reviews.map((rev) => {
                        let tags: string[] = [];
                        try {
                          tags = JSON.parse(rev.tagsJson || "[]");
                        } catch {
                          tags = [];
                        }
                        const emoji =
                          rev.emojiSentiment === "VERY_GOOD"
                            ? "🤩"
                            : rev.emojiSentiment === "GOOD"
                            ? "🙂"
                            : "😞";
                        return (
                          <div
                            key={rev.id}
                            className="p-4 rounded-[14px] border border-[#e7e9e2] bg-[#fbfcf9]"
                          >
                            <div className="flex justify-between items-center text-[14px]">
                              <b>
                                {emoji} {rev.authorName}{" "}
                                {rev.isVerifiedDineIn && (
                                  <span className="text-[10px] ml-1.5 px-2 py-0.5 rounded-full bg-[#e8f1e7] text-[#286647]">
                                    Verified Dine-In
                                  </span>
                                )}
                              </b>
                              <span className="text-[#5d694f] font-bold">★ {rev.rating}</span>
                            </div>
                            <p className="text-[13px] text-[#536058] mt-1.5 mb-2">{rev.comment}</p>
                            {tags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {tags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="text-[10px] px-2 py-0.5 rounded-full bg-[#f2f5ec] text-[#687a4c] font-semibold"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </section>
              </div>

              {/* Sticky Right Column: Advance Dine-In Request Card */}
              <aside className="bg-white border border-[#e7e9e2] rounded-[22px] p-6 shadow-[0_16px_45px_#25382a12] lg:sticky lg:top-24 space-y-4">
                <div>
                  <div className="text-[#286647] text-[11px] font-bold tracking-[1.6px] uppercase">
                    Optional Advance Request
                  </div>
                  <h2 className="font-playfair font-bold text-[24px] m-0 mt-1">
                    Order for your arrival
                  </h2>
                </div>

                <div className="p-3 bg-[#f3f6ee] rounded-[11px] text-[#627266] text-[13px] leading-[1.5]">
                  🍲 Choose your meal and expected arrival time. The Khanawal accepts first;{" "}
                  <b>you pay only after vendor acceptance</b>.
                </div>

                <div>
                  <label className="block text-[13px] font-semibold mb-1.5">
                    When do you expect to arrive?
                  </label>
                  <select
                    value={arrivalWindow}
                    onChange={(e) => setArrivalWindow(e.target.value)}
                    className="w-full p-2.5 border border-[#e7e9e2] rounded-[10px] bg-white outline-[#9fc2a1] text-[14px]"
                  >
                    <option>In 30 minutes</option>
                    <option>In 45 minutes</option>
                    <option>In 1 hour</option>
                    <option>Choose a time with vendor</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[13px] font-semibold mb-1.5">
                    Customization note (optional)
                  </label>
                  <input
                    value={customizationNote}
                    onChange={(e) => setCustomizationNote(e.target.value)}
                    placeholder="e.g. Less oil, extra bhakri"
                    className="w-full p-2.5 border border-[#e7e9e2] rounded-[10px] outline-[#9fc2a1] text-[14px]"
                  />
                </div>

                <div className="border-t border-[#e7e9e2] pt-3 space-y-1.5 text-[13px]">
                  {totalItems === 0 ? (
                    <div className="text-[#738078]">No dishes selected yet. Add items from Today’s menu.</div>
                  ) : (
                    detail.menuItems
                      .filter((m) => (basket[m.id] || 0) > 0)
                      .map((m) => (
                        <div key={m.id} className="flex justify-between">
                          <span>
                            {basket[m.id]} × {m.name}
                          </span>
                          <b>₹{basket[m.id] * m.price}</b>
                        </div>
                      ))
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#e7e9e2] font-bold text-[15px]">
                    <span>Estimated total</span>
                    <span>₹{totalAmount}</span>
                  </div>
                </div>

                {orderError && (
                  <div className="p-2.5 rounded-[10px] bg-[#fdf2f0] border border-[#e7b9b2] text-[#a73c31] text-[13px]">
                    {orderError}
                  </div>
                )}

                <button
                  type="button"
                  disabled={submittingOrder}
                  onClick={submitAdvanceOrder}
                  className="w-full bg-[#286647] text-white rounded-[11px] px-4 py-3 font-bold text-[14px] cursor-pointer disabled:opacity-60"
                >
                  {submittingOrder
                    ? "Sending request..."
                    : user
                    ? "Request order (No charge yet) →"
                    : "Log in & Request order →"}
                </button>

                <div className="text-center text-[12px] text-[#738078]">
                  Or visit directly without ordering ahead — all meals are served at the Khanawal.
                </div>
              </aside>
            </div>
          </div>
        )}
      </main>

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

export default function KhanawalProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#fbfcf9] flex items-center justify-center text-[#738078]">
          Loading Khanawal page...
        </div>
      }
    >
      <KhanawalProfileContent />
    </Suspense>
  );
}
