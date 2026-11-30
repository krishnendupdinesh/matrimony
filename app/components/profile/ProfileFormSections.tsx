"use client";
// app/components/profile/ProfileFormSections.tsx — shared profile form sections reused by both member /profile and Admin Edit Profile.
import type { ChangeEvent, ReactNode } from "react";
import type { PartnerPreferences } from "@/lib/types";

export const KERALA_DISTRICTS = [
  "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam",
  "Kottayam", "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta",
  "Thiruvananthapuram", "Thrissur", "Wayanad",
];

export const STATES = [
  "Kerala", "Tamil Nadu", "Karnataka", "Other state in India", "Outside India",
];

export const RELIGIONS = ["Hindu", "Christian", "Muslim", "Jain", "Other"];

export const STARS = [
  "Ashwathi", "Bharani", "Karthika", "Rohini", "Makayiram", "Thiruvathira",
  "Punartham", "Pooyam", "Ayilyam", "Makam", "Pooram", "Uthram", "Atham",
  "Chithira", "Chothi", "Vishakham", "Anizham", "Thrikketta", "Moolam",
  "Pooradam", "Uthradam", "Thiruvonam", "Avittam", "Chathayam",
  "Pooruruttathi", "Uthrattathi", "Revathi",
];

export const RASIS = [
  "Mesham", "Edavam", "Mithunam", "Karkidakam", "Chingam", "Kanni",
  "Thulam", "Vrischikam", "Dhanu", "Makaram", "Kumbham", "Meenam",
];

export const INCOME_RANGES = [
  "Not earning / Student",
  "Below ₹2 lakh",
  "₹2–4 lakh",
  "₹4–6 lakh",
  "₹6–8 lakh",
  "₹8–10 lakh",
  "₹10–15 lakh",
  "₹15–20 lakh",
  "₹20–30 lakh",
  "₹30–50 lakh",
  "₹50–75 lakh",
  "₹75 lakh – ₹1 crore",
  "₹1 crore and above",
  "Prefer not to say",
];

export const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0"));
export const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, "0"));

export const INITIAL_PROFILE_FORM = {
  profileFor: "Myself",
  name: "",
  email: "",
  gender: "",
  dob: "",
  height: "",
  bodyType: "",
  maritalStatus: "Never married",
  motherTongue: "Malayalam",
  state: "Kerala",
  district: "",
  otherDistrict: "",
  place: "",
  houseName: "",
  pincode: "",
  landmark: "",
  mapLink: "",
  addressVisibility: "Accepted matches only",
  religion: "Hindu",
  community: "",
  subCommunity: "",
  education: "",
  college: "",
  occupation: "",
  employer: "",
  income: "",
  workLocation: "",
  fatherOccupation: "",
  motherOccupation: "",
  siblings: "",
  familyType: "Nuclear",
  familyStatus: "Middle class",
  star: "",
  rasi: "",
  dosham: "No dosham",
  birthHour: "",
  birthMinute: "",
  birthPeriod: "AM",
  placeOfBirth: "",
  diet: "Vegetarian",
  smoking: "No",
  drinking: "No",
  about: "",
};

export type ProfileFormData = typeof INITIAL_PROFILE_FORM;

export const INITIAL_PREFERENCES: PartnerPreferences = {
  ageMin: 21,
  ageMax: 35,
  heightMin: 145,
  heightMax: 190,
  religion: "",
  community: "",
  districts: [],
  education: "",
  maritalStatus: "Never married",
  diet: "",
  dosham: "",
};

export const PROFILE_FIELD_LABELS: Record<string, string> = {
  profileFor: "Profile created for",
  name: "Full name",
  gender: "Gender",
  dob: "Date of birth",
  height: "Height (cm)",
  bodyType: "Body type",
  maritalStatus: "Marital status",
  motherTongue: "Mother tongue",
  state: "State / country",
  district: "District",
  otherDistrict: "District / city",
  place: "Place / town",
  houseName: "House name",
  pincode: "Pincode",
  landmark: "Nearest landmark",
  mapLink: "Google Maps link",
  addressVisibility: "Address visibility",
  religion: "Religion",
  community: "Community / caste",
  subCommunity: "Sub-community",
  education: "Highest education",
  college: "College / university",
  occupation: "Occupation",
  employer: "Employer",
  income: "Annual income",
  workLocation: "Work location",
  fatherOccupation: "Father's occupation",
  motherOccupation: "Mother's occupation",
  siblings: "Siblings",
  familyType: "Family type",
  familyStatus: "Family status",
  star: "Star (nakshathram)",
  rasi: "Rasi",
  dosham: "Dosham",
  birthHour: "Birth hour",
  birthMinute: "Birth minute",
  birthPeriod: "Birth AM/PM",
  placeOfBirth: "Place of birth",
  diet: "Diet",
  smoking: "Smoking",
  drinking: "Drinking",
  about: "About me",
};

// Maps a profile object from the API into ProfileFormData.
export function apiProfileToForm(p: Record<string, unknown>): ProfileFormData {
  const dobStr = p.dob ? String(p.dob).slice(0, 10) : "";
  const timeOfBirth = String(p.timeOfBirth || "");
  const timeMatch = timeOfBirth.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  const stateVal = String(p.state || "Kerala");
  const isKeralaState = stateVal === "Kerala";
  const rawGender = String(p.gender || "").toLowerCase();
  const existingGender = rawGender === "female" ? "Female" : rawGender === "male" ? "Male" : "";
  const rawEmail = String(p.email || "");
  const realEmail = rawEmail && !rawEmail.endsWith("@member.sammatham.in") ? rawEmail : "";

  return {
    profileFor: String(p.profileFor || "Myself"),
    name: String(p.name || ""),
    email: realEmail,
    gender: existingGender,
    dob: dobStr,
    height: p.heightCm ? String(p.heightCm) : "",
    bodyType: String(p.bodyType || ""),
    maritalStatus: String(p.maritalStatus || "Never married"),
    motherTongue: String(p.motherTongue || "Malayalam"),
    state: stateVal,
    district: isKeralaState ? String(p.district || "") : "",
    otherDistrict: isKeralaState ? "" : String(p.district || ""),
    place: String(p.place || ""),
    houseName: String(p.houseName || ""),
    pincode: String(p.pincode || ""),
    landmark: String(p.landmark || ""),
    mapLink: String(p.mapLink || ""),
    addressVisibility: String(p.addressVisibility || "Accepted matches only"),
    religion: String(p.religion || "Hindu"),
    community: String(p.community || ""),
    subCommunity: String(p.subCommunity || ""),
    education: String(p.education || ""),
    college: String(p.college || ""),
    occupation: String(p.occupation || ""),
    employer: String(p.employer || ""),
    income: String(p.income || ""),
    workLocation: String(p.workLocation || ""),
    fatherOccupation: String(p.fatherOccupation || ""),
    motherOccupation: String(p.motherOccupation || ""),
    siblings: String(p.siblings || ""),
    familyType: String(p.familyType || "Nuclear"),
    familyStatus: String(p.familyStatus || "Middle class"),
    star: String(p.star || ""),
    rasi: String(p.rasi || ""),
    dosham: String(p.dosham || "No dosham"),
    birthHour: timeMatch ? timeMatch[1].padStart(2, "0") : "",
    birthMinute: timeMatch ? timeMatch[2] : "",
    birthPeriod: timeMatch ? timeMatch[3].toUpperCase() : "AM",
    placeOfBirth: String(p.placeOfBirth || ""),
    diet: String(p.diet || "Vegetarian"),
    smoking: String(p.smoking || "No"),
    drinking: String(p.drinking || "No"),
    about: String(p.about || ""),
  };
}

// Converts ProfileFormData into the backend PUT payload (optionally excluding email for admin edits).
export function formToApiPayload(form: ProfileFormData, { includeEmail = true } = {}) {
  const isKerala = form.state === "Kerala";
  const resolvedDistrict = isKerala ? form.district : form.otherDistrict;
  const timeOfBirth =
    form.birthHour && form.birthMinute
      ? `${form.birthHour}:${form.birthMinute} ${form.birthPeriod}`
      : "";

  const payload: Record<string, unknown> = {
    profileFor: form.profileFor,
    name: form.name.trim(),
    gender: form.gender ? form.gender.toLowerCase() : undefined,
    dob: form.dob || undefined,
    heightCm: form.height ? Number(form.height) : undefined,
    bodyType: form.bodyType,
    maritalStatus: form.maritalStatus,
    motherTongue: form.motherTongue,
    state: form.state,
    district: resolvedDistrict,
    place: form.place,
    pincode: form.pincode,
    houseName: form.houseName,
    landmark: form.landmark,
    mapLink: form.mapLink,
    addressVisibility: form.addressVisibility,
    religion: form.religion,
    community: form.community,
    subCommunity: form.subCommunity,
    education: form.education,
    college: form.college,
    occupation: form.occupation,
    employer: form.employer,
    income: form.income,
    workLocation: form.workLocation,
    fatherOccupation: form.fatherOccupation,
    motherOccupation: form.motherOccupation,
    siblings: form.siblings,
    familyType: form.familyType,
    familyStatus: form.familyStatus,
    star: form.star,
    rasi: form.rasi,
    dosham: form.dosham,
    timeOfBirth,
    placeOfBirth: form.placeOfBirth,
    diet: form.diet,
    smoking: form.smoking,
    drinking: form.drinking,
    about: form.about,
  };

  if (includeEmail) {
    payload.email = form.email.trim().toLowerCase() || undefined;
  }

  return payload;
}

export interface FieldDiffItem {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

// Computes human-readable field diffs for the admin save confirmation summary.
export function computeProfileDiff(
  original: ProfileFormData,
  next: ProfileFormData,
  origPrefs?: PartnerPreferences,
  nextPrefs?: PartnerPreferences,
): FieldDiffItem[] {
  const diffs: FieldDiffItem[] = [];
  for (const key of Object.keys(PROFILE_FIELD_LABELS) as (keyof ProfileFormData)[]) {
    if (key === "email") continue;
    const oldV = String(original[key] ?? "").trim();
    const newV = String(next[key] ?? "").trim();
    if (oldV !== newV) {
      diffs.push({
        field: key,
        label: PROFILE_FIELD_LABELS[key] || key,
        oldValue: oldV || "—",
        newValue: newV || "—",
      });
    }
  }

  if (origPrefs && nextPrefs) {
    const prefLabels: Record<keyof PartnerPreferences, string> = {
      ageMin: "Partner min age",
      ageMax: "Partner max age",
      heightMin: "Partner min height (cm)",
      heightMax: "Partner max height (cm)",
      religion: "Partner religion",
      community: "Partner community",
      districts: "Partner districts",
      education: "Partner education",
      maritalStatus: "Partner marital status",
      diet: "Partner diet",
      dosham: "Partner dosham",
    };

    for (const key of Object.keys(prefLabels) as (keyof PartnerPreferences)[]) {
      const oldV = Array.isArray(origPrefs[key])
        ? (origPrefs[key] as string[]).join(", ")
        : String(origPrefs[key] ?? "").trim();
      const newV = Array.isArray(nextPrefs[key])
        ? (nextPrefs[key] as string[]).join(", ")
        : String(nextPrefs[key] ?? "").trim();
      if (oldV !== newV) {
        diffs.push({
          field: `preferences.${key}`,
          label: prefLabels[key],
          oldValue: oldV || "—",
          newValue: newV || "—",
        });
      }
    }
  }

  return diffs;
}

function Field({
  label,
  hint,
  children,
  wide,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`field ${wide ? "field--wide" : ""}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function SelectField({
  value,
  onChange,
  options,
  placeholder,
}: {
  value: string;
  onChange: (e: ChangeEvent<HTMLSelectElement>) => void;
  options: string[];
  placeholder?: string;
}) {
  return (
    <select value={value} onChange={onChange}>
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}

interface ProfileFormSectionsProps {
  form: ProfileFormData;
  setField: (
    k: keyof ProfileFormData,
  ) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => void;
  genderLocked?: boolean;
  hideEmail?: boolean;
  sectionClassName?: string;
}

// Reusable profile form sections (basic, location, community, education/job, family, horoscope, lifestyle, about).
export function ProfileFormSections({
  form,
  setField,
  genderLocked = false,
  hideEmail = false,
  sectionClassName = "card pf__sec",
}: ProfileFormSectionsProps) {
  const isKerala = form.state === "Kerala";
  const select = (k: keyof ProfileFormData, options: string[], placeholder?: string) => (
    <SelectField value={form[k]} onChange={setField(k)} options={options} placeholder={placeholder} />
  );

  return (
    <>
      {/* BASIC */}
      <section className={sectionClassName}>
        <h2>Basic details</h2>
        <div className="grid">
          <Field label="Profile created for">
            {select("profileFor", ["Myself", "Son", "Daughter", "Brother", "Sister", "Relative"])}
          </Field>
          <Field label="Full name *">
            <input value={form.name} onChange={setField("name")} />
          </Field>
          {!hideEmail && (
            <Field label="Email address *" hint="Used for notifications and account recovery">
              <input
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={form.email}
                onChange={setField("email")}
              />
            </Field>
          )}
          {genderLocked ? (
            <Field label="Gender" hint="Locked after registration. Contact support to change.">
              <input value={form.gender || "—"} disabled readOnly />
            </Field>
          ) : (
            <Field label="Gender *" hint={hideEmail ? undefined : "Can only be set once."}>
              {select("gender", ["Male", "Female"], "Select gender")}
            </Field>
          )}
          <Field label="Date of birth *">
            <input type="date" value={form.dob} onChange={setField("dob")} />
          </Field>
          <Field label="Height (cm)">
            <input type="number" min={120} max={220} value={form.height} onChange={setField("height")} />
          </Field>
          <Field label="Body type">
            {select("bodyType", ["Slim", "Average", "Athletic", "Heavy"], "Select body type")}
          </Field>
          <Field label="Marital status">
            {select("maritalStatus", ["Never married", "Divorced", "Widowed", "Awaiting divorce"])}
          </Field>
          <Field label="Mother tongue">
            {select("motherTongue", ["Malayalam", "Tamil", "Kannada", "Hindi", "English", "Other"])}
          </Field>
        </div>
      </section>

      {/* LOCATION */}
      <section className={sectionClassName} id="location">
        <h2>Location</h2>
        <div className="grid">
          <Field label="State / country *">{select("state", STATES)}</Field>
          {isKerala ? (
            <Field label="District *">{select("district", KERALA_DISTRICTS, "Select district")}</Field>
          ) : (
            <Field label="District / city *">
              <input value={form.otherDistrict} onChange={setField("otherDistrict")} />
            </Field>
          )}
          <Field label="Place / town *" hint="For example Aluva, Chalakudy or Taliparamba">
            <input value={form.place} onChange={setField("place")} />
          </Field>
          <Field label="Pincode">
            <input inputMode="numeric" maxLength={6} value={form.pincode} onChange={setField("pincode")} />
          </Field>
          <Field label="House name" hint="Used for your address only, not shown on your public profile">
            <input value={form.houseName} onChange={setField("houseName")} />
          </Field>
          <Field label="Nearest landmark">
            <input value={form.landmark} onChange={setField("landmark")} />
          </Field>
          <Field label="House location (Google Maps link)" wide hint="Optional. Paste a link from Google Maps">
            <input
              type="url"
              placeholder="https://maps.app.goo.gl/..."
              value={form.mapLink}
              onChange={setField("mapLink")}
            />
          </Field>
          <Field label="Who can see my house address and map link" wide>
            {select("addressVisibility", [
              "Only me",
              "Accepted matches only",
              "Premium members I accept",
            ])}
          </Field>
        </div>
        {!hideEmail && (
          <p className="note">
            Everyone sees your district and place. Your house name and map link stay hidden unless you allow them above.
          </p>
        )}
      </section>

      {/* COMMUNITY */}
      <section className={sectionClassName}>
        <h2>Religion and community</h2>
        <div className="grid">
          <Field label="Religion">{select("religion", RELIGIONS)}</Field>
          <Field label="Community / caste">
            <input value={form.community} onChange={setField("community")} />
          </Field>
          <Field label="Sub-community">
            <input value={form.subCommunity} onChange={setField("subCommunity")} />
          </Field>
        </div>
      </section>

      {/* EDUCATION & CAREER */}
      <section className={sectionClassName}>
        <h2>Education and career</h2>
        <div className="grid">
          <Field label="Highest education">
            <input value={form.education} onChange={setField("education")} placeholder="B.Tech, MBBS, MBA..." />
          </Field>
          <Field label="College / university">
            <input value={form.college} onChange={setField("college")} />
          </Field>
          <Field label="Occupation">
            <input value={form.occupation} onChange={setField("occupation")} />
          </Field>
          <Field label="Employer">
            <input value={form.employer} onChange={setField("employer")} />
          </Field>
          <Field label="Annual income">{select("income", INCOME_RANGES, "Select range")}</Field>
          <Field label="Work location">
            <input value={form.workLocation} onChange={setField("workLocation")} />
          </Field>
        </div>
      </section>

      {/* FAMILY */}
      <section className={sectionClassName}>
        <h2>Family</h2>
        <div className="grid">
          <Field label="Father's occupation">
            <input value={form.fatherOccupation} onChange={setField("fatherOccupation")} />
          </Field>
          <Field label="Mother's occupation">
            <input value={form.motherOccupation} onChange={setField("motherOccupation")} />
          </Field>
          <Field label="Siblings">
            <input value={form.siblings} onChange={setField("siblings")} placeholder="1 brother, married" />
          </Field>
          <Field label="Family type">{select("familyType", ["Nuclear", "Joint"])}</Field>
          <Field label="Family status">
            {select("familyStatus", ["Middle class", "Upper middle class", "Affluent"])}
          </Field>
        </div>
      </section>

      {/* HOROSCOPE */}
      <section className={sectionClassName}>
        <h2>Horoscope</h2>
        <div className="grid">
          <Field label="Star (nakshathram)">{select("star", STARS, "Select star")}</Field>
          <Field label="Rasi">{select("rasi", RASIS, "Select rasi")}</Field>
          <Field label="Dosham">
            {select("dosham", ["No dosham", "Chovva dosham", "Other dosham", "Don't know"])}
          </Field>
          <div className="field">
            <span>Time of birth</span>
            <div className="time-row">
              <select aria-label="Birth hour" value={form.birthHour} onChange={setField("birthHour")}>
                <option value="">Hour</option>
                {HOURS.map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
              <select aria-label="Birth minute" value={form.birthMinute} onChange={setField("birthMinute")}>
                <option value="">Min</option>
                {MINUTES.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
              <select aria-label="AM or PM" value={form.birthPeriod} onChange={setField("birthPeriod")}>
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            </div>
          </div>
          <Field label="Place of birth">
            <input value={form.placeOfBirth} onChange={setField("placeOfBirth")} />
          </Field>
        </div>
      </section>

      {/* LIFESTYLE */}
      <section className={sectionClassName}>
        <h2>Lifestyle</h2>
        <div className="grid">
          <Field label="Diet">{select("diet", ["Vegetarian", "Non-vegetarian", "Eggetarian"])}</Field>
          <Field label="Smoking">{select("smoking", ["No", "Occasionally", "Yes"])}</Field>
          <Field label="Drinking">{select("drinking", ["No", "Occasionally", "Yes"])}</Field>
        </div>
      </section>

      {/* ABOUT */}
      <section className={sectionClassName}>
        <h2>About me</h2>
        <Field label="Tell families about yourself" wide hint={`${form.about.length}/500`}>
          <textarea rows={5} maxLength={500} value={form.about} onChange={setField("about")} />
        </Field>
      </section>
    </>
  );
}

// Reusable Partner Preferences form section (used in Admin Edit Profile tab).
export function PartnerPreferencesSection({
  prefs,
  onChange,
  sectionClassName = "card pf__sec",
}: {
  prefs: PartnerPreferences;
  onChange: (next: PartnerPreferences) => void;
  sectionClassName?: string;
}) {
  const toggleDistrict = (d: string) => {
    const exists = prefs.districts.includes(d);
    const next = exists ? prefs.districts.filter((x) => x !== d) : [...prefs.districts, d];
    onChange({ ...prefs, districts: next });
  };

  return (
    <section className={sectionClassName}>
      <h2>Partner preferences</h2>
      <div className="grid">
        <Field label="Min age">
          <input
            type="number"
            min={18}
            max={75}
            value={prefs.ageMin}
            onChange={(e) => onChange({ ...prefs, ageMin: Number(e.target.value) || 21 })}
          />
        </Field>
        <Field label="Max age">
          <input
            type="number"
            min={18}
            max={80}
            value={prefs.ageMax}
            onChange={(e) => onChange({ ...prefs, ageMax: Number(e.target.value) || 35 })}
          />
        </Field>
        <Field label="Min height (cm)">
          <input
            type="number"
            min={100}
            max={220}
            value={prefs.heightMin}
            onChange={(e) => onChange({ ...prefs, heightMin: Number(e.target.value) || 145 })}
          />
        </Field>
        <Field label="Max height (cm)">
          <input
            type="number"
            min={100}
            max={240}
            value={prefs.heightMax}
            onChange={(e) => onChange({ ...prefs, heightMax: Number(e.target.value) || 190 })}
          />
        </Field>
        <Field label="Preferred religion">
          <SelectField
            value={prefs.religion}
            onChange={(e) => onChange({ ...prefs, religion: e.target.value })}
            options={RELIGIONS}
            placeholder="Any religion"
          />
        </Field>
        <Field label="Preferred community">
          <input
            value={prefs.community}
            placeholder="Any community"
            onChange={(e) => onChange({ ...prefs, community: e.target.value })}
          />
        </Field>
        <Field label="Preferred marital status">
          <SelectField
            value={prefs.maritalStatus}
            onChange={(e) => onChange({ ...prefs, maritalStatus: e.target.value })}
            options={["Never married", "Divorced", "Widowed", "Awaiting divorce"]}
            placeholder="Any"
          />
        </Field>
        <Field label="Preferred education">
          <input
            value={prefs.education}
            placeholder="Any education"
            onChange={(e) => onChange({ ...prefs, education: e.target.value })}
          />
        </Field>
        <Field label="Preferred diet">
          <SelectField
            value={prefs.diet}
            onChange={(e) => onChange({ ...prefs, diet: e.target.value })}
            options={["Vegetarian", "Non-vegetarian", "Eggetarian"]}
            placeholder="Any diet"
          />
        </Field>
        <Field label="Preferred dosham">
          <SelectField
            value={prefs.dosham}
            onChange={(e) => onChange({ ...prefs, dosham: e.target.value })}
            options={["No dosham", "Chovva dosham", "Other dosham", "Don't know"]}
            placeholder="Any"
          />
        </Field>
      </div>
      <div style={{ marginTop: 12 }}>
        <span style={{ fontSize: 12.5, fontWeight: 500, display: "block", marginBottom: 6 }}>
          Preferred Kerala districts
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {KERALA_DISTRICTS.map((d) => {
            const active = prefs.districts.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDistrict(d)}
                className={active ? "btn btn--solid btn--sm" : "btn btn--outline btn--sm"}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
