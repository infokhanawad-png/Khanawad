const express = require('express');
const prisma = require('../lib/prisma');
const { requireRole, logAudit } = require('../middleware/auth');

const router = express.Router();
router.use(requireRole('ADMIN'));

// GET /api/admin/overview -> Pilot measures, applications, live kitchens, reviews, audit logs
router.get('/overview', async (_req, res) => {
  try {
    const [khanawalsRaw, orders, reviews, auditLogs, ads] = await Promise.all([
      prisma.orm.public.Khanawal
        .include('menuItems')
        .include('orders', (o) => o.count())
        .include('reviews', (r) => r.count())
        .orderBy((k) => k.createdAt.desc())
        .all(),
      prisma.orm.public.Order
        .include('khanawal', (k) => k.select('name', 'city'))
        .include('customer', (c) => c.select('phone', 'name'))
        .orderBy((o) => o.createdAt.desc())
        .limit(30)
        .all(),
      prisma.orm.public.Review
        .include('khanawal', (k) => k.select('id', 'name', 'area', 'status'))
        .orderBy((r) => r.createdAt.desc())
        .all(),
      prisma.orm.public.AuditLog
        .orderBy((a) => a.createdAt.desc())
        .limit(40)
        .all(),
      prisma.orm.public.AdCampaign
        .include('khanawal', (k) => k.select('name', 'city'))
        .orderBy((a) => a.createdAt.desc())
        .all(),
    ]);

    // Keep the response shape the API always had: relation counts under `_count`.
    const khanawals = khanawalsRaw.map(({ orders: orderCount, reviews: reviewCount, ...khanawal }) => ({
      ...khanawal,
      _count: { orders: orderCount, reviews: reviewCount },
    }));

    const liveVendors = khanawals.filter((k) => k.status === 'LIVE').length;
    const pendingApps = khanawals.filter((k) => k.status === 'PENDING_REVIEW').length;
    const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID').length;
    const servedOrders = orders.filter((o) => o.status === 'SERVED').length;
    const avgRating =
      khanawals.length > 0
        ? Math.round((khanawals.reduce((s, k) => s + k.rating, 0) / khanawals.length) * 10) / 10
        : 4.8;

    res.json({
      pilotMeasures: {
        applicationsReviewed: khanawals.length,
        pendingApplications: pendingApps,
        vendorsLive: liveVendors,
        totalOrders: orders.length,
        paidOrders,
        servedOrders,
        avgRating,
      },
      khanawals,
      orders,
      reviews,
      auditLogs,
      ads,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/applications/:id/review -> Approve or Reject with reason & recommendations
router.post('/applications/:id/review', async (req, res) => {
  try {
    const { decision, rejectionReason = '', recommendations = '' } = req.body; // APPROVE | REJECT
    if (!['APPROVE', 'REJECT'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be APPROVE or REJECT.' });
    }

    const nextStatus = decision === 'APPROVE' ? 'APPROVED_FEE_PENDING' : 'NOT_APPROVED';
    const updated = await prisma.orm.public.Khanawal
      .where({ id: req.params.id })
      .update({
        status: nextStatus,
        rejectionReason: decision === 'REJECT' ? rejectionReason : null,
        recommendations: recommendations || null,
      });

    await logAudit({
      actorRole: 'ADMIN',
      action: `APPLICATION_${decision}`,
      entityType: 'KHANAWAL',
      entityId: updated.id,
      details: { name: updated.name, rejectionReason, recommendations },
    });

    res.json({ khanawal: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/khanawals/:id/confirm-fee -> Confirm platform fee & set renewal cycle -> LIVE
router.post('/khanawals/:id/confirm-fee', async (req, res) => {
  try {
    const { planBillingCycle = 'MONTHLY' } = req.body;
    const days = planBillingCycle === 'YEARLY' ? 365 : planBillingCycle === 'QUARTERLY' ? 90 : 30;
    const renewalDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const updated = await prisma.orm.public.Khanawal
      .where({ id: req.params.id })
      .update({
        feeStatus: 'PAID_CONFIRMED',
        status: 'LIVE',
        planBillingCycle,
        renewalDate,
      });

    await logAudit({
      actorRole: 'ADMIN',
      action: 'FEE_CONFIRMED_LISTING_LIVE',
      entityType: 'KHANAWAL',
      entityId: updated.id,
      details: { planBillingCycle, renewalDate },
    });

    res.json({ khanawal: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/khanawals/:id/status -> Close/suspend or reactivate based on review & tag recommendations
router.post('/khanawals/:id/status', async (req, res) => {
  try {
    const { status, reason = '', tags = [] } = req.body; // LIVE | SUSPENDED
    const updated = await prisma.orm.public.Khanawal
      .where({ id: req.params.id })
      .update({
        status,
        ...(reason ? { recommendations: reason } : {}),
        ...(Array.isArray(tags) && tags.length > 0 ? { adminTagsJson: JSON.stringify(tags) } : {}),
      });

    await logAudit({
      actorRole: 'ADMIN',
      action: `KHANAWAL_STATUS_${status}`,
      entityType: 'KHANAWAL',
      entityId: updated.id,
      details: { reason, tags },
    });

    res.json({ khanawal: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/reviews/:id -> Moderate review (APPROVED | FLAGGED | HIDDEN)
router.patch('/reviews/:id', async (req, res) => {
  try {
    const { moderationStatus } = req.body;
    const review = await prisma.orm.public.Review
      .where({ id: req.params.id })
      .update({ moderationStatus });

    await logAudit({
      actorRole: 'ADMIN',
      action: `REVIEW_${moderationStatus}`,
      entityType: 'REVIEW',
      entityId: review.id,
      details: { khanawalId: review.khanawalId },
    });

    res.json({ review });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
