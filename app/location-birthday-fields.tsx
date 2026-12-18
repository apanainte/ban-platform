import { monthNames, type LocationBirthdayErrors } from "@/lib/location-birthday";

// Current location and birthday (R27), shared by the apply form and Add member.
type Values = { city: string; country: string; birthDay: number | null; birthMonth: number | null };

export function LocationBirthdayFields({
  errors = {},
  values,
}: {
  errors?: LocationBirthdayErrors;
  values?: Values;
}) {
  return (
    <>
      <label>
        City you live in
        <input name="city" autoComplete="address-level2" defaultValue={values?.city} required />
      </label>
      {errors.city ? <p className="error">{errors.city}</p> : null}

      <label>
        Country you live in
        <input name="country" autoComplete="country-name" defaultValue={values?.country} required />
      </label>
      {errors.country ? <p className="error">{errors.country}</p> : null}

      <fieldset>
        <legend>Birthday (no year)</legend>
        <label>
          Day
          <input
            name="birthDay"
            type="number"
            min={1}
            max={31}
            defaultValue={values?.birthDay ?? undefined}
            required
          />
        </label>
        <label>
          Month
          <select name="birthMonth" required defaultValue={values?.birthMonth ? String(values.birthMonth) : ""}>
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
