"use client";

import { useCallback, useEffect, useState } from "react";
import Header from "@/components/Header";
import { AuthPanel } from "@/components/LoginModal";
import { apiFetch, clearStoredAuth, getStoredToken } from "@/lib/api";
import { LangCode } from "@/lib/i18n";
import { Khanawal, Order, Review, User } from "@/lib/types";

interface AuditEntry {
  id: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  detailsJson: string;
  createdAt: string;
}

interface AdminOverview {
  pilotMeasures: {
    applicationsReviewed: number;
    pendingApplications: number;
    vendorsLive: number;
    totalOrders: number;
    paidOrders: number;
    servedOrders: number;
    avgRating: number;
  };
  khanawals: Khanawal[];
  orders: Order[];
  reviews: (Review & { khanawal: { id: string; name: string; area: string; status: string } })[];
  auditLogs: AuditEntry[];
}

export default function AdminDashboardPage() {
  const [lang, setLang] = useState<LangCode>("en");
  const [user, setUser] = useState<User | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewDoc, setPreviewDoc] = useState<{ title: string; name: string; url: string } | null>(null);
  const [toast, setToast] = useState("");
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [tagInputs, setTagInputs] = useState<Record<string, string>>({});
  const [cycles, setCycles] = useState<Record<string, string>>({});

  useEffect(() => {
    if (getStoredToken()) {
      apiFetch<{ user: User }>("/api/auth/me")
        .then((res) => setUser(res.user))
        .catch(() => clearStoredAuth())
        .finally(() => setAuthChecked(true));
    } else {
      setAuthChecked(true);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    if (!user || user.role !== "ADMIN") return;
    try {
      const res = await apiFetch<AdminOverview>("/api/admin/overview");
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user?.role === "ADMIN") {
      setLoading(true);
      loadOverview();
    }
  }, [user?.role, loadOverview]);

  async function reviewApp(id: string, decision: "APPROVE" | "REJECT") {
    const reason = rejectReasons[id] || "Needs clearer residential kitchen license or photos.";
    await apiFetch(`/api/admin/applications/${id}/review`, {
      method: "POST",
      body: JSON.stringify({
        decision,
        rejectionReason: decision === "REJECT" ? reason : "",
        recommendations:
          decision === "APPROVE"
            ? "Approved by Admin. Proceed to platform fee confirmation."
            : "Update kitchen photos/license and resubmit.",
      }),
    });
    setToast(`Application ${decision === "APPROVE" ? "approved" : "marked not approved"}.`);
    await loadOverview();
  }

  async function confirmFee(id: string) {
    const planBillingCycle = cycles[id] || "MONTHLY";
    await apiFetch(`/api/admin/khanawals/${id}/confirm-fee`, {
      method: "POST",
      body: JSON.stringify({ planBillingCycle }),
    });
    setToast(`Platform fee confirmed (${planBillingCycle} renewal) — Khanawal is now LIVE!`);
    await loadOverview();
  }

  async function updateKitchenStatus(id: string, status: "LIVE" | "SUSPENDED") {
    const rawTags = tagInputs[id] || "";
    const tags = rawTags
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await apiFetch(`/api/admin/khanawals/${id}/status`, {
      method: "POST",
      body: JSON.stringify({
        status,
        reason:
          status === "SUSPENDED"
            ? "Service paused based on review check & tag recommendations."
            : "Reactivated after review check.",
        tags,
      }),
    });
    setToast(`Khanawal status set to ${status}.`);
    await loadOverview();
  }

  async function moderateReview(id: string, moderationStatus: "APPROVED" | "FLAGGED" | "HIDDEN") {
    await apiFetch(`/api/admin/reviews/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ moderationStatus }),
    });
    setToast(`Review marked ${moderationStatus}.`);
    await loadOverview();
  }

  function handleLogout() {
    clearStoredAuth();
    setUser(null);
    setData(null);
  }

  return (
    <div className="min-h-screen bg-[#fbfcf9] text-[#202b24]">
      <Header
        lang={lang}
        onChangeLang={setLang}
        user={user}
        onLogout={handleLogout}
      />

      {!authChecked ? (
        <div className="max-w-[1240px] mx-auto px-7 py-16 text-center text-[#738078]">
          Checking admin session...
        </div>
      ) : !user || user.role !== "ADMIN" ? (
        <main className="max-w-[1240px] mx-auto px-7 max-[520px]:px-4 py-10 flex flex-col items-center gap-4">
          {user && user.role !== "ADMIN" && (
            <div className="p-3.5 rounded-[14px] bg-[#fff7ed] border border-[#f2cca8] text-[#9a4d17] text-[13px] max-w-[500px] w-full flex justify-between items-center gap-3">
              <span>
                You are currently signed in as <b>{user.role}</b> ({user.phone}). Sign in with an{" "}
                <b>Admin</b> account below to open the Admin Panel.
              </span>
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-full bg-white border border-[#f2cca8] font-bold text-[12px] cursor-pointer shrink-0"
              >
                Switch account
              </button>
            </div>
          )}

          <AuthPanel
            lang={lang}
            defaultRole="ADMIN"
            lockRole={true}
            onVerified={(loggedUser) => setUser(loggedUser)}
          />
        </main>
      ) : (
      <main className="max-w-[1240px] mx-auto px-7 max-[520px]:px-4 py-8 space-y-6">
        <div className="flex flex-wrap justify-between items-end gap-4">
          <div>
            <div className="text-[#286647] text-[12px] font-bold tracking-[1.8px] uppercase">
              Admin Governance &amp; Pilot Operations
            </div>
            <h1 className="font-playfair font-bold text-[34px] m-0 mt-1">
              Khanawal Admin Panel
            </h1>
            <p className="text-[#738078] text-[14px] m-0 mt-1">
              Review applications, confirm fee &amp; renewal cycles, check reviews/tags, and manage service status.
            </p>
          </div>
          <button
            type="button"
            onClick={loadOverview}
            className="px-4 py-2 rounded-[10px] border border-[#e7e9e2] bg-white font-semibold text-[13px] cursor-pointer"
          >
            ↻ Refresh metrics
          </button>
        </div>

        {toast && (
          <div className="p-3 rounded-[12px] bg-[#e8f1e7] border border-[#a8c4aa] text-[#286647] text-[13px] font-semibold flex justify-between">
            <span>{toast}</span>
            <button type="button" onClick={() => setToast("")} className="cursor-pointer font-bold">
              ×
            </button>
          </div>
        )}

        {loading || !data ? (
          <p className="text-[#738078]">Loading Admin overview...</p>
        ) : (
          <>
            {/* Pilot Measures */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                { label: "Applications reviewed", val: data.pilotMeasures.applicationsReviewed },
                { label: "Pending review", val: data.pilotMeasures.pendingApplications },
                { label: "Vendors live", val: data.pilotMeasures.vendorsLive },
                { label: "Advance requests", val: data.pilotMeasures.totalOrders },
                { label: "Paid orders", val: data.pilotMeasures.paidOrders },
                { label: "Avg rating", val: `★ ${data.pilotMeasures.avgRating}` },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className="bg-white border border-[#e7e9e2] rounded-[16px] p-4"
                >
                  <div className="text-[11px] font-semibold text-[#738078] uppercase">
                    {kpi.label}
                  </div>
                  <div className="font-playfair font-bold text-[26px] text-[#286647] mt-1">
                    {kpi.val}
                  </div>
                </div>
              ))}
            </section>

            {/* Vendor Enrollment, Fee Cycle & Review-based Service Stop */}
            <section className="bg-white border border-[#e7e9e2] rounded-[20px] p-5 space-y-4">
              <h2 className="font-playfair font-bold text-[24px] m-0">
                Vendor Enrollment, Fee Renewal &amp; Review Check
              </h2>
              <div className="space-y-3">
                {data.khanawals.map((k) => {
                  let tags: string[] = [];
                  try {
                    tags = JSON.parse(k.adminTagsJson || "[]");
                  } catch {
                    tags = [];
                  }
                  return (
                    <div
                      key={k.id}
                      className="p-4 rounded-[16px] border border-[#e7e9e2] bg-[#fbfcf9] space-y-3"
                    >
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-bold text-[17px] m-0">{k.name}</h3>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                                k.status === "LIVE"
                                  ? "bg-[#e8f1e7] text-[#286647]"
                                  : k.status === "PENDING_REVIEW"
                                  ? "bg-[#fff7ed] text-[#9a4d17]"
                                  : k.status === "SUSPENDED" || k.status === "NOT_APPROVED"
                                  ? "bg-[#fdf2f0] text-[#b9493f]"
                                  : "bg-[#eef4ff] text-[#3264b8]"
                              }`}
                            >
                              {k.status}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-white border border-[#e7e9e2]">
                              AI: {k.aiCheckStatus}
                            </span>
                          </div>
                          <div className="text-[13px] text-[#738078] mt-1">
                            {k.area} · {k.phone} · Tier: {k.onboardingTier} (₹{k.feeAmount}) · Plan:{" "}
                            {k.marketingPlan} · Fee: <b>{k.feeStatus}</b> · Cycle:{" "}
                            <b>{k.planBillingCycle}</b>
                            {k.renewalDate &&
                              ` · Renews: ${new Date(k.renewalDate).toLocaleDateString()}`}
                          </div>
                          {(k.licenseNumber ||
                            k.foodSafetyDocUrl ||
                            k.panNumber ||
                            k.panDocUrl ||
                            k.aadhaarNumber ||
                            k.aadhaarDocUrl) && (
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px]">
                              {k.licenseNumber && (
                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#e7e9e2] text-[#202b24] font-semibold">
                                  FSSAI: {k.licenseNumber}
                                </span>
                              )}
                              {k.panNumber && (
                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#e7e9e2] text-[#202b24] font-semibold">
                                  PAN: {k.panNumber}
                                </span>
                              )}
                              {k.aadhaarNumber && (
                                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#e7e9e2] text-[#202b24] font-semibold">
                                  Aadhaar: {k.aadhaarNumber}
                                </span>
                              )}
                              {k.foodSafetyDocUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `${k.name} · Food Safety Document`,
                                      name: k.foodSafetyDocName || "Food_Safety_Document",
                                      url: k.foodSafetyDocUrl || "",
                                    })
                                  }
                                  className="px-3 py-1 rounded-full bg-[#e8f1e7] hover:bg-[#d8e8d6] text-[#286647] font-bold cursor-pointer"
                                >
                                  📄 FSSAI Doc
                                </button>
                              )}
                              {k.panDocUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `${k.name} · PAN Card`,
                                      name: k.panDocName || "PAN_Card",
                                      url: k.panDocUrl || "",
                                    })
                                  }
                                  className="px-3 py-1 rounded-full bg-[#eef4ff] hover:bg-[#dde9ff] text-[#2c5aa0] font-bold cursor-pointer"
                                >
                                  🪪 PAN Card
                                </button>
                              )}
                              {k.aadhaarDocUrl && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewDoc({
                                      title: `${k.name} · Aadhaar Card`,
                                      name: k.aadhaarDocName || "Aadhaar_Card",
                                      url: k.aadhaarDocUrl || "",
                                    })
                                  }
                                  className="px-3 py-1 rounded-full bg-[#fff7ed] hover:bg-[#fdebd3] text-[#9a4d17] font-bold cursor-pointer"
                                >
                                  🪪 Aadhaar Card
                                </button>
                              )}
                            </div>
                          )}
                          {k.aiCheckNotes && (
                            <div className="text-[12px] text-[#536058] mt-1">
                              {k.aiCheckNotes}
                            </div>
                          )}
                          {tags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 mt-2">
                              {tags.map((tag) => (
                                <span
                                  key={tag}
                                  className="text-[10px] px-2 py-0.5 rounded-full bg-[#e8f1e7] text-[#286647] font-bold"
                                >
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="text-right text-[13px]">
                          <b>★ {k.rating}</b> ({k.reviewCount} reviews)
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#e7e9e2]">
                        {k.status === "PENDING_REVIEW" && (
                          <>
                            <button
                              type="button"
                              onClick={() => reviewApp(k.id, "APPROVE")}
                              className="bg-[#286647] text-white px-3.5 py-2 rounded-[9px] text-[12px] font-bold cursor-pointer"
                            >
                              ✓ Approve application
                            </button>
                            <input
                              value={rejectReasons[k.id] || ""}
                              onChange={(e) =>
                                setRejectReasons((p) => ({ ...p, [k.id]: e.target.value }))
                              }
                              placeholder="Reason if rejecting..."
                              className="p-2 border border-[#e7e9e2] rounded-[9px] text-[12px] bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => reviewApp(k.id, "REJECT")}
                              className="bg-white border border-[#e7b9b2] text-[#b9493f] px-3 py-2 rounded-[9px] text-[12px] font-bold cursor-pointer"
                            >
                              Not approved
                            </button>
                          </>
                        )}

                        {(k.status === "APPROVED_FEE_PENDING" || k.feeStatus === "UNPAID") &&
                          k.status !== "NOT_APPROVED" && (
                            <div className="flex items-center gap-2">
                              <select
                                value={cycles[k.id] || "MONTHLY"}
                                onChange={(e) =>
                                  setCycles((p) => ({ ...p, [k.id]: e.target.value }))
                                }
                                className="p-2 border border-[#e7e9e2] rounded-[9px] text-[12px] bg-white"
                              >
                                <option value="MONTHLY">Monthly Renewal</option>
                                <option value="QUARTERLY">Quarterly Renewal</option>
                                <option value="YEARLY">Yearly Renewal</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => confirmFee(k.id)}
                                className="bg-[#286647] text-white px-3.5 py-2 rounded-[9px] text-[12px] font-bold cursor-pointer"
                              >
                                Confirm Fee &amp; Activate Listing
                              </button>
                            </div>
                          )}

                        {/* Close / Stop Service basis of review & recommendation of tags */}
                        <div className="flex flex-wrap items-center gap-2 ml-auto">
                          <input
                            value={tagInputs[k.id] || ""}
                            onChange={(e) =>
                              setTagInputs((p) => ({ ...p, [k.id]: e.target.value }))
                            }
                            placeholder="Recommend tags (comma sep)"
                            className="p-2 border border-[#e7e9e2] rounded-[9px] text-[12px] bg-white"
                          />
                          {k.status === "LIVE" ? (
                            <button
                              type="button"
                              onClick={() => updateKitchenStatus(k.id, "SUSPENDED")}
                              className="bg-white border border-[#e7b9b2] text-[#b9493f] px-3 py-2 rounded-[9px] text-[12px] font-bold cursor-pointer"
                            >
                              Stop / Pause Service
                            </button>
                          ) : k.status === "SUSPENDED" ? (
                            <button
                              type="button"
                              onClick={() => updateKitchenStatus(k.id, "LIVE")}
                              className="bg-[#286647] text-white px-3 py-2 rounded-[9px] text-[12px] font-bold cursor-pointer"
                            >
                              Reactivate Listing
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Review & Video Moderation + Audit Log */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <section className="bg-white border border-[#e7e9e2] rounded-[20px] p-5 space-y-3">
                <h2 className="font-playfair font-bold text-[22px] m-0">
                  Review Check &amp; Video Moderation
                </h2>
                {data.reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="p-3 rounded-[12px] border border-[#e7e9e2] bg-[#fbfcf9] space-y-1.5"
                  >
                    <div className="flex justify-between text-[13px]">
                      <b>
                        {rev.khanawal.name} · {rev.authorName} ({rev.emojiSentiment})
                      </b>
                      <span className="font-bold text-[#286647]">{rev.moderationStatus}</span>
                    </div>
                    <p className="text-[13px] text-[#536058] m-0">{rev.comment}</p>
                    {rev.videoUrl && (
                      <div className="text-[11px] text-[#286647] font-semibold">
                        🎥 Attached Review Video: {rev.videoUrl}
                      </div>
                    )}
                    <div className="flex gap-2 pt-1">
                      {(["APPROVED", "FLAGGED", "HIDDEN"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => moderateReview(rev.id, st)}
                          className={`px-2.5 py-1 rounded-[7px] text-[11px] font-bold border cursor-pointer ${
                            rev.moderationStatus === st
                              ? "bg-[#286647] text-white border-[#286647]"
                              : "bg-white border-[#e7e9e2] text-[#536058]"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </section>

              <section className="bg-white border border-[#e7e9e2] rounded-[20px] p-5 space-y-3">
                <h2 className="font-playfair font-bold text-[22px] m-0">
                  System Audit Log
                </h2>
                <div className="max-h-[460px] overflow-auto space-y-2">
                  {data.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-[10px] border border-[#e7e9e2] text-[12px] bg-[#fbfcf9]"
                    >
                      <div className="flex justify-between font-bold">
                        <span className="text-[#286647]">{log.action}</span>
                        <span className="text-[#738078]">
                          {new Date(log.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="text-[#536058]">
                        {log.actorRole} · {log.entityType} ({log.entityId.slice(0, 12)})
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
      )}

      {previewDoc && (
        <div
          className="fixed inset-0 bg-[#17221db0] flex items-center justify-center p-4 z-30"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewDoc(null);
          }}
        >
          <div className="bg-white rounded-[22px] w-[min(680px,100%)] max-h-[90vh] overflow-auto p-5 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start gap-2">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#286647]">
                  Food Safety Verification
                </div>
                <h3 className="font-playfair font-bold text-[22px] m-0">{previewDoc.title}</h3>
                <div className="text-[12px] text-[#738078]">{previewDoc.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="bg-[#f1f3ed] rounded-[9px] w-8 h-8 text-[18px] text-[#536058] cursor-pointer"
              >
                ×
              </button>
            </div>

            {previewDoc.url.startsWith("data:image/") ||
            /\.(png|jpe?g|webp|gif)(\?|$)/i.test(previewDoc.url) ? (
              <img
                src={previewDoc.url}
                alt={previewDoc.name}
                className="w-full max-h-[60vh] object-contain rounded-[12px] border border-[#e7e9e2] bg-[#fbfcf9]"
              />
            ) : (
              <div className="p-5 rounded-[14px] bg-[#f8faf6] border border-[#e7e9e2] text-center space-y-3">
                <div className="text-[14px] font-semibold">📄 {previewDoc.name}</div>
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  download={previewDoc.name}
                  className="inline-block bg-[#286647] text-white px-5 py-2.5 rounded-full text-[13px] font-bold"
                >
                  Open / Download Food Safety Document ↗
                </a>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
