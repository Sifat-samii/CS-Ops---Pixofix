-- Serialize leave-range checks for the same employee. The prior trigger's
-- overlap query alone could admit two concurrent requests under READ COMMITTED.
CREATE OR REPLACE FUNCTION leave_request_prevent_overlap()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('PENDING', 'APPROVED') THEN
    -- The user row exists by FK. Locking it makes competing inserts and
    -- reviews wait until the first transaction commits before checking range.
    PERFORM 1 FROM "User" WHERE id = NEW."userId" FOR UPDATE;

    IF EXISTS (
      SELECT 1
      FROM "LeaveRequest" AS other
      WHERE other."userId" = NEW."userId"
        AND other.id <> NEW.id
        AND other.status IN ('PENDING', 'APPROVED')
        AND daterange(other."startDate", other."endDate", '[]') &&
            daterange(NEW."startDate", NEW."endDate", '[]')
    ) THEN
      RAISE EXCEPTION 'That range overlaps another pending or approved request.'
        USING ERRCODE = 'exclusion_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
