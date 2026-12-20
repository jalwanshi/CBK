BEGIN;

CREATE TABLE IF NOT EXISTS public.receipt_links_v9 (
  booking_id UUID PRIMARY KEY
    REFERENCES public.bookings(id) ON DELETE CASCADE,

  customer_id UUID NOT NULL,

  token UUID UNIQUE NOT NULL
    DEFAULT gen_random_uuid(),

  expires TIMESTAMPTZ NOT NULL
);

ALTER TABLE public.receipt_links_v9
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.receipt_links_v9
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.receipt_link_v9(
  p_id UUID
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  c UUID;
  result UUID;
BEGIN

  SELECT customer_id
  INTO STRICT c
  FROM public.bookings
  WHERE id = p_id
    AND owner_id = auth.uid()
    AND booking_status = 'confirmed'
    AND archived_at IS NULL
  FOR UPDATE;

  INSERT INTO public.receipt_links_v9 AS l (
    booking_id,
    customer_id,
    expires
  )
  VALUES (
    p_id,
    c,
    now() + interval '30 days'
  )

  ON CONFLICT (booking_id)
  DO UPDATE SET

    token = CASE
      WHEN l.customer_id = c
       AND l.expires > now()
      THEN l.token
      ELSE gen_random_uuid()
    END,

    customer_id = c,
    expires = EXCLUDED.expires

  RETURNING token INTO result;

  RETURN result;

END;
$$;


CREATE OR REPLACE FUNCTION public.read_receipt_v9(
  p_token UUID
)
RETURNS JSONB
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$

SELECT jsonb_build_object(

  'brand',
  COALESCE(
    NULLIF(p.business_name, ''),
    p.full_name,
    'Travel Partner'
  ),

  'car', v.name,
  'booking_number', b.booking_number,
  'start_at', b.start_at,
  'pickup', b.pickup,
  'drop_place', b.drop_place,
  'via_stops', b.via_stops,

  'status', b.status,
  'journey_status', b.journey_status,

  'fare_type', b.fare_type,
  'rate', b.rate,
  'min_km', b.min_km,
  'base_price', b.base_price,
  'free_km', b.free_km,
  'fixed_price', b.fixed_price,
  'estimated_km', b.estimated_km,

  'chargeable_distance', b.chargeable_distance,
  'final_approved_fare', b.final_approved_fare,

  'driver_charge', b.driver_charge,
  'toll', b.toll,
  'parking', b.parking,
  'night_halt', b.night_halt,
  'waiting_charges', b.waiting_charges,
  'extra_km_charges', b.extra_km_charges,
  'other_charge', b.other_charge,

  'discount', b.discount,
  'discount_type', b.discount_type,
  'discount_value', b.discount_value,

  'booking_fee', b.booking_fee,
  'gst_enabled', b.gst_enabled,
  'gst_rate', b.gst_rate,

  'payments', (

    SELECT jsonb_agg(
      jsonb_build_object(
        'amount', m.amount,
        'allocation', m.allocation,
        'adjusts_bill', m.adjusts_bill,
        'category', m.category,
        'is_advance', m.is_advance,
        'transaction_status', m.transaction_status
      )
    )

    FROM public.payments m

    WHERE m.booking_id = b.id
      AND m.owner_id = b.owner_id
      AND m.transaction_status = 'completed'
      AND m.category <> 'reversal'

  )

)

FROM public.receipt_links_v9 l

JOIN public.bookings b
  ON b.id = l.booking_id

JOIN public.profiles p
  ON p.id = b.owner_id

JOIN public.vehicles v
  ON v.id = b.vehicle_id
  AND v.owner_id = b.owner_id

WHERE l.token = p_token
  AND l.expires > now()
  AND l.customer_id = b.customer_id
  AND b.booking_status = 'confirmed'
  AND b.archived_at IS NULL;

$$;


REVOKE ALL ON FUNCTION
public.receipt_link_v9(UUID),
public.read_receipt_v9(UUID)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
public.receipt_link_v9(UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION
public.read_receipt_v9(UUID)
TO anon, authenticated;

COMMIT;