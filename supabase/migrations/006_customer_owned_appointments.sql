-- Allow signed-in customers to read only their own profile and booking records.
DROP POLICY IF EXISTS "customer_read_own" ON customers;
CREATE POLICY "customer_read_own" ON customers
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "customer_read_own" ON appointments;
CREATE POLICY "customer_read_own" ON appointments
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM customers
      WHERE customers.id = appointments.customer_id
        AND customers.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "customer_read_own" ON customer_addresses;
CREATE POLICY "customer_read_own" ON customer_addresses
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM customers
      WHERE customers.id = customer_addresses.customer_id
        AND customers.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "customer_read_own" ON appointment_services;
CREATE POLICY "customer_read_own" ON appointment_services
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM appointments
      JOIN customers ON customers.id = appointments.customer_id
      WHERE appointments.id = appointment_services.appointment_id
        AND customers.user_id = auth.uid()
    )
  );
