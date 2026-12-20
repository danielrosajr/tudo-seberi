select coalesce(jsonb_agg(jsonb_build_array(listing,seq) order by seq),'[]'::jsonb)
from review.editorial_events where action='aprovar';
