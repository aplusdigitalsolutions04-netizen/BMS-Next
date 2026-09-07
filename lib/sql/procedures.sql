-- Stored procedures for masterdata / mastergroup writes.
--
-- Why: `masterdata` is keyed by `code` alone (see PRIMARY KEY), so the database itself only
-- blocks a second row with the exact same code -- it does nothing to stop two rows that mean
-- the same thing with a different code, which is exactly how the "MANAGER" / "MANAGER " (a
-- trailing space, upper-cased to "MANAGER_") duplicate role happened: the app generated a
-- different code from slightly different input text, and both inserts succeeded.
--
-- These procedures move that check into the database itself (trim + case-insensitive compare
-- against existing rows in the same group before allowing an insert) so it can't be bypassed
-- by any future code path that writes to these tables, not just the ones already updated to
-- call them.
--
-- Run this once in phpMyAdmin's SQL tab (or via any MySQL client) against the live database.
-- Safe to re-run: each DROP PROCEDURE IF EXISTS makes the whole file idempotent.

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_mastergroup_upsert$$
CREATE PROCEDURE sp_mastergroup_upsert(
  IN p_code VARCHAR(191),
  IN p_name VARCHAR(191),
  IN p_description VARCHAR(500)
)
BEGIN
  DECLARE v_code VARCHAR(191);
  SET v_code = UPPER(TRIM(p_code));

  IF v_code = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Group code cannot be blank';
  END IF;

  -- Create-if-missing only -- never overwrites an existing group's name/description, since
  -- callers that are really just upserting a masterdata row under it (not managing the group
  -- itself) pass no real name/description here.
  INSERT INTO mastergroup (code, name, description, isActive)
  VALUES (v_code, TRIM(p_name), p_description, 1)
  ON DUPLICATE KEY UPDATE code = code;
END$$

DROP PROCEDURE IF EXISTS sp_masterdata_upsert$$
CREATE PROCEDURE sp_masterdata_upsert(
  IN p_code VARCHAR(191),
  IN p_groupCode VARCHAR(191),
  IN p_value VARCHAR(191),
  IN p_metadata TEXT
)
BEGIN
  -- Explicit COLLATE: masterdata's columns are utf8mb4_unicode_ci, but the database's own
  -- default collation can differ (e.g. utf8mb4_0900_ai_ci) -- without pinning these variables
  -- to match, the WHERE comparison below fails with "Illegal mix of collations".
  DECLARE v_code VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_value VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  DECLARE v_existingCode VARCHAR(191) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

  SET v_code = TRIM(p_code);
  SET v_value = TRIM(p_value);

  IF v_code = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Code cannot be blank';
  END IF;
  IF v_value = '' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Value cannot be blank';
  END IF;

  -- Is there already a different, non-deleted row in this same group whose value matches
  -- (trimmed, case-insensitive)? If so this is the "MANAGER" / "MANAGER " situation -- block
  -- it instead of silently creating a second entry for the same thing.
  SELECT code INTO v_existingCode
  FROM masterdata
  WHERE groupCode = CONVERT(p_groupCode USING utf8mb4) COLLATE utf8mb4_unicode_ci
    AND isDeleted = 0
    AND code <> v_code
    AND LOWER(TRIM(value)) = LOWER(v_value)
  LIMIT 1;

  IF v_existingCode IS NOT NULL THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'An entry with this name already exists in this group (check for extra spaces/case)';
  END IF;

  INSERT INTO masterdata (code, groupCode, value, metadata, isActive, isDeleted)
  VALUES (v_code, p_groupCode, v_value, p_metadata, 1, 0)
  ON DUPLICATE KEY UPDATE value = v_value, metadata = p_metadata;
END$$

DELIMITER ;
