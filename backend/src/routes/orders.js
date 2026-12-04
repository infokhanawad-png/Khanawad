const express = require('express');
const prisma = require('../lib/prisma');
const { requireAuth, logAudit } = require('../middleware/auth');

const router = express.Router();

// POST /api/orders -> Create advance dine-in request (PENDING_VENDOR, no charge yet)
router.post('/', requireAuth, async (req, res) => {
  try {
    const {
      khanawalId,
      arrivalWindow,
      customizationNote = '',
      orderChannel = 'ADVANCE_WEB',
      items = [],
    } = req.body;

    if (!khanawalId || !arrivalWindow || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Khanawal, arrival window, and at least one menu item are required.' });
    }

    const khanawal = await prisma.khanawal.findFirst({
      where: { OR: [{ id: khanawalId }, { slug: khanawalId }] },
      include: { menuItems: true },
    });

    if (!khanawal || khanawal.status !== 'LIVE') {
      return res.status(404).json({ error: 'This Khanawal is not currently accepting orders.' });
    }

    const menuMap = new Map(khanawal.menuItems.map((m) => [m.id, m]));
    const normalizedItems = [];
    let totalAmount = 0;

    for (const entry of items) {
      const menuItem = menuMap.get(entry.menuItemId) || khanawal.menuItems.find((m) => m.name === entry.name);
      if (!menuItem || !menuItem.isAvailable) continue;
      const qty = Math.max(1, parseInt(entry.quantity, 10) || 1);
      totalAmount += menuItem.price * qty;
      normalizedItems.push({
        menuItemId: menuItem.id,
        name: menuItem.name,
        price: menuItem.price,
        quantity: qty,
      });
    }

    if (normalizedItems.length === 0) {
      return res.status(400).json({ error: 'No available menu items selected.' });
    }

    const orderCode = `KHW-${Math.floor(1000 + Math.random() * 9000)}`;
    const expiresAt = new Date(Date.now() + 12 * 60 * 1000); // 12 min vendor response window

    const order = await prisma.order.create({
      data: {
        orderCode,
        customerId: req.user.id,
        khanawalId: khanawal.id,
        status: 'PENDING_VENDOR',
        arrivalWindow,
        customizationNote,
        orderChannel,
        totalAmount,
        paymentStatus: 'UNPAID',
        expiresAt,
        items: { create: normalizedItems },
      },
      include: {
        items: true,
        khanawal: { select: { id: true, slug: true, name: true, area: true, address: true, phone: true, googleMapsUrl: true } },
      },
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ORDER_REQUESTED',
      entityType: 'ORDER',
      entityId: order.id,
      details: { orderCode, totalAmount, arrivalWindow, orderChannel },
    });

    res.status(201).json({ order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders/mine
router.get('/mine', requireAuth, async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { customerId: req.user.id },
      include: {
        items: true,
        khanawal: { select: { id: true, slug: true, name: true, area: true, address: true, phone: true, googleMapsUrl: true } },
        reviews: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ orders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/orders/:id
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        items: true,
        khanawal: true,
        reviews: true,
      },
    });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    res.json({ order });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/orders/:id/pay -> Only allowed when ACCEPTED
router.post('/:id/pay', requireAuth, async (req, res) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    if (order.status !== 'ACCEPTED') {
      return res.status(400).json({ error: `Payment is only allowed after vendor acceptance (current status: ${order.status}).` });
    }

    const paymentRef = `UPI-KHW-${Math.floor(10000 + Math.random() * 90000)}`;
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'PAID',
        paymentStatus: 'PAID',
        paymentRef,
        paidAt: new Date(),
      },
      include: {
        items: true,
        khanawal: { select: { id: true, slug: true, name: true, area: true, address: true, phone: true, googleMapsUrl: true } },
      },
    });

    await logAudit({
      actorId: req.user.id,
      actorRole: req.user.role,
      action: 'ORDER_PAID',
      entityType: 'ORDER',
      entityId: order.id,
      details: { paymentRef, amount: order.totalAmount },
    });

    res.json({ order: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
