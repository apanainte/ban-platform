import { monthNames, type LocationBirthdayErrors } from "@/lib/location-birthday";

// Current location and birthday (R27), shared by the apply form and Add member.
export function LocationBirthdayFields({ errors = {} }: { errors?: LocationBirthdayErrors }) {
  return (
    <>
      <label>
        City you live in
        <input name="city" autoComplete="address-level2" required />
      </label>
      {errors.city ? <p className="error">{errors.city}</p> : null}

      <label>
        Country you live in
        <input name="country" autoComplete="country-name" required />
      </label>
      {errors.country ? <p className="error">{errors.country}</p> : null}

      <fieldset>
        <legend>Birthday (no year)</legend>
        <label>
          Day
          <input name="birthDay" type="number" min={1} max={31} required />
        </label>
        <label>
          Month
          <select name="birthMonth" required defaultValue="">
            <option value="" disabled>
              Choose
            </option>
            {monthNames.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {errors.birthday ? <p className="error">{errors.birthday}</p> : null}
    </>
  );
}
