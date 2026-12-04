const express = require('express');
const prisma = require('../lib/prisma');
const { optionalAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/khanawals?city=Pune&type=all&q=&maxDistance=10&sort=recommended
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      city,
      type = 'all',
      q = '',
      maxDistance = '15',
      sort = 'recommended',
    } = req.query;

    const where = { status: 'LIVE' };
    if (city && city !== 'All') {
      where.city = String(city);
    }

    const maxDist = parseFloat(maxDistance) || 15;
    let items = await prisma.khanawal.findMany({
      where,
      include: {
        menuItems: { where: { isAvailable: true } },
        reviews: {
          where: { moderationStatus: 'APPROVED' },
          orderBy: { createdAt: 'desc' },
          take: 5,
        },
      },
    });

    const queryLower = String(q).trim().toLowerCase();
    items = items.filter((k) => {
      const mealMatch =
        type === 'all' || k.kind === type || k.kind === 'both';
      const searchMatch =
        !queryLower ||
        `${k.name} ${k.area} ${k.city} ${k.typeLabel} ${k.todaysSpecial || ''}`
          .toLowerCase()
          .includes(queryLower);
      const radiusMatch = k.distanceKm <= maxDist;
      return mealMatch && searchMatch && radiusMatch;
    });

    if (sort === 'nearest') {
      items.sort((a, b) => a.distanceKm - b.distanceKm);
    } else if (sort === 'top_rated') {
      items.sort((a, b) => b.rating - a.rating);
    } else if (type === 'all') {
      // Prioritize Veg & Non-Veg mix kitchens when "All meals" is selected
      items.sort((a, b) => {
        const aMix = a.kind === 'both' ? 0 : 1;
        const bMix = b.kind === 'both' ? 0 : 1;
        return aMix - bMix || a.distanceKm - b.distanceKm || b.rating - a.rating;
      });
    } else {
      items.sort((a, b) => a.distanceKm - b.distanceKm || b.rating - a.rating);
    }

    const ads = await prisma.adCampaign.findMany({
      where: {
        isActive: true,
        ...(city && city !== 'All' ? { city: String(city) } : {}),
      },
      include: {
        khanawal: {
          select: { id: true, slug: true, name: true, area: true, city: true, coverImage: true, typeLabel: true },
        },
      },
      take: 4,
    });

    res.json({ khanawals: items, ads });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/khanawals/:idOrSlug
router.get('/:idOrSlug', optionalAuth, async (req, res) => {
  try {
    const key = req.params.idOrSlug;
    const khanawal = await prisma.khanawal.findFirst({
      where: {
        OR: [{ id: key }, { slug: key }],
      },
      include: {
        menuItems: true,
        reviews: {
          where: { moderationStatus: 'APPROVED' },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!khanawal) {
      return res.status(404).json({ error: 'Khanawal not found.' });
    }

    const emojiCounts = { BAD: 0, GOOD: 0, VERY_GOOD: 0 };
    for (const r of khanawal.reviews) {
      if (emojiCounts[r.emojiSentiment] !== undefined) {
        emojiCounts[r.emojiSentiment] += 1;
      }
    }

    res.json({
      khanawal: {
        ...khanawal,
        phone: khanawal.phone,
        address: khanawal.address,
        emojiCounts,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
