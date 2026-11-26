import pg from 'pg';
import fs from 'fs';
import path from 'path';

const { Client } = pg;

const connectionString =
  'postgres://postgres.qrqmibxwibkszosikxbc:csKj!jtL*BC%268rA@aws-0-us-east-1.pooler.supabase.com:5432/postgres';

const DEFAULT_SEGMENTS = [
  {
    sort_order: 1,
    label: 'Rs 500 Free',
    win_title: 'Rs 500 Free',
    win_description: 'JACKPOT! You Won Rs 500 OFF on orders of Rs 4,999+.',
    icon_type: 'ticket',
    reward_type: 'fixed_amount',
    discount_value: 500,
    min_spend: 4999,
    probability_weight: 5,
    is_zero_chance: false,
    is_jackpot: true,
    is_active: true,
  },
  {
    sort_order: 2,
    label: 'Rs 99 Delivery',
    win_title: 'Rs 99 Flat Delivery',
    win_description: 'Awesome! Enjoy Flat Rs 99 Nationwide Delivery on your order.',
    icon_type: 'truck',
    reward_type: 'flat_shipping',
    discount_value: 99,
    min_spend: 0,
    probability_weight: 35,
    is_zero_chance: false,
    is_jackpot: false,
    is_active: true,
  },
  {
    sort_order: 3,
    label: 'Free Delivery',
    win_title: 'FREE Delivery',
    win_description: 'You Won 100% FREE Delivery on orders of Rs 1,999+!',
    icon_type: 'truck',
    reward_type: 'free_shipping',
    discount_value: 0,
    min_spend: 1999,
    probability_weight: 30,
    is_zero_chance: false,
    is_jackpot: false,
    is_active: true,
  },
  {
    sort_order: 4,
    label: 'Mystery Gift',
    win_title: 'Free Mystery Gift',
    win_description: 'Lucky Spin! Claim a Free Mystery Gift with your order of Rs 2,999+.',
    icon_type: 'gift',
    reward_type: 'free_gift',
    discount_value: 0,
    min_spend: 2999,
    probability_weight: 5,
    is_zero_chance: false,
    is_jackpot: false,
    is_active: true,
  },
  {
    sort_order: 5,
    label: 'T-Shirt',
    win_title: 'Free Branded T-Shirt',
    win_description: 'Grand Prize! You Won a Free T-Shirt with orders of Rs 4,999+.',
    icon_type: 'shirt',
    reward_type: 'free_gift',
    discount_value: 0,
    min_spend: 4999,
    probability_weight: 0,
    is_zero_chance: true,
    is_jackpot: true,
    is_active: true,
  },
  {
    sort_order: 6,
    label: 'Sweatshirt',
    win_title: 'Free Sweatshirt',
    win_description: 'Grand Prize! You Won a Free Sweatshirt with orders of Rs 4,999+.',
    icon_type: 'shirt',
    reward_type: 'free_gift',
    discount_value: 0,
    min_spend: 4999,
    probability_weight: 0,
    is_zero_chance: true,
    is_jackpot: true,
    is_active: true,
  },
  {
    sort_order: 7,
    label: 'Hoodie',
    win_title: 'Free Cozy Hoodie',
    win_description: 'MEGA JACKPOT! You Won a Free Hoodie with orders of Rs 5,999+.',
    icon_type: 'sparkles',
    reward_type: 'free_gift',
    discount_value: 0,
    min_spend: 5999,
    probability_weight: 0,
    is_zero_chance: true,
    is_jackpot: true,
    is_active: true,
  },
  {
    sort_order: 8,
    label: '10% OFF',
    win_title: '10% Extra OFF',
    win_description: 'Sweet! Enjoy 10% Extra Discount on orders of Rs 1,500+.',
    icon_type: 'percent',
    reward_type: 'percentage',
    discount_value: 10,
    min_spend: 1500,
    probability_weight: 25,
    is_zero_chance: false,
    is_jackpot: false,
    is_active: true,
  },
];

async function setup() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to live PostgreSQL DB...');

    const sqlPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '20261126_spin_wheel_and_popup_modes.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf-8');
    await client.query(sql);
    console.log('Applied 20261126_spin_wheel_and_popup_modes.sql successfully.');

    const { rows } = await client.query('SELECT COUNT(*)::int AS cnt FROM public.spin_wheel_segments');
    if (rows[0].cnt === 0) {
      for (const seg of DEFAULT_SEGMENTS) {
        await client.query(
          `INSERT INTO public.spin_wheel_segments
            (sort_order, label, win_title, win_description, icon_type, reward_type, discount_value, min_spend, probability_weight, is_zero_chance, is_jackpot, is_active)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            seg.sort_order,
            seg.label,
            seg.win_title,
            seg.win_description,
            seg.icon_type,
            seg.reward_type,
            seg.discount_value,
            seg.min_spend,
            seg.probability_weight,
            seg.is_zero_chance,
            seg.is_jackpot,
            seg.is_active,
          ]
        );
      }
      console.log('Seeded 8 default Spin Wheel segments.');
    } else {
      console.log(`Spin Wheel already has ${rows[0].cnt} segments.`);
    }
  } catch (err) {
    console.error('Setup failed:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

setup();
