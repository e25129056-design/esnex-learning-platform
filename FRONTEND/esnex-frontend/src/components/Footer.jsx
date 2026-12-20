import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, Mail, Phone, MapPin, Facebook, Twitter, Linkedin } from "lucide-react";
import API from "../api/axios";

const LEGACY_PHONES = new Set(["+220 123 4567", "+2201234567", "+232 76 123 456", "+23276123456"]);
const LEGACY_ADDRESSES = new Set([
  "brikama, west coast region, the gambia",
  "brikama, west coast region the gambia",
  "banjul, the gambia",
  "freetown, sierra leone",
]);

const normalizePhone = (value) => String(value || "").trim().replace(/^\++/, "+");
const normalizeAddress = (value) => String(value || "").replace(/\r?\n+/g, ", ").replace(/\s+,/g, ",").trim();

const isLegacyPhone = (value) => {
  const norm = normalizePhone(value).replace(/\s+/g, "");
  return !norm || LEGACY_PHONES.has(normalizePhone(value)) || LEGACY_PHONES.has(norm);
};

const isLegacyAddress = (value) => {
  const norm = normalizeAddress(value).toLowerCase();
  return !norm || LEGACY_ADDRESSES.has(norm);
};

const extractCardDetail = (cards, keywords) => {
  if (!Array.isArray(cards)) return "";
  const match = cards.find((card) => {
    const title = String(card?.title || "").toLowerCase();
    return keywords.some((kw) => title.includes(kw));
  });
  return match?.detail || "";
};

export default function Footer({ homepage: homepageProp }) {
  const [fetchedHomepage, setFetchedHomepage] = useState(null);

  useEffect(() => {
    if (homepageProp) return;
    let active = true;
    API.get("/homepage", { params: { _t: Date.now() }, headers: { "Cache-Control": "no-cache" } })
      .then((res) => {
        if (active) setFetchedHomepage(res.data?.homepage || null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [homepageProp]);

  const homepage = homepageProp || fetchedHomepage;
  const footerData = homepage?.footer || {};
  const contactData = homepage?.contact || {};
  const cards = contactData.cards || [];

  const cardPhone = normalizePhone(extractCardDetail(cards, ["call", "phone"]).split(/\r?\n/)[0]);
  const cardAddress = normalizeAddress(extractCardDetail(cards, ["location", "address"]));
  const cardEmail = String(extractCardDetail(cards, ["email"])).trim();

  const email = footerData.email || contactData.email || cardEmail || "esnexhelpdesk@gmail.com";

  const phoneCandidates = [
    footerData.phone,
    contactData.phone,
    cardPhone,
    contactData.whatsapp,
  ].map(normalizePhone).filter(Boolean);
  const phone = phoneCandidates.find((p) => !isLegacyPhone(p)) || phoneCandidates[0] || "+220 872228142";

  const addressCandidates = [
    footerData.address,
    contactData.location,
    cardAddress,
  ].map(normalizeAddress).filter(Boolean);
  const address =
    addressCandidates.find((a) => !isLegacyAddress(a)) ||
    addressCandidates[0] ||
    "Latrikunda Sabiji, Kanifing, The Gambia";

  const social = footerData.social || contactData.social || {};

  return (
    <footer className="bg-[#082B59] text-white border-t border-white/10 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#08B7B0] flex items-center justify-center text-white">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="leading-none">
                <span className="text-lg font-extrabold tracking-tight text-white">ESNEX</span>
                <span className="block text-[10px] font-semibold tracking-wider uppercase text-[#F5B82E]">
                  Learning
                </span>
              </div>
            </Link>
            <p className="text-sm text-slate-300 leading-relaxed">
              An all-in-one online learning and WASSCE assessment platform empowering learners and institutions across The Gambia and West Africa.
            </p>
            <div className="flex items-center gap-3 pt-1">
              {social.facebook && (
                <a
                  href={social.facebook}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook"
                  className="w-9 h-9 rounded-lg bg-white/10 hover:bg-[#08B7B0] flex items-center justify-center transition-colors"
                >
                  <Facebook className="w-4 h-4" />
                </a>
              )}
              {social.twitter && (
                <a
                  href={social.twitter}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Twitter"
                  className="w-9 h-9 rounded-lg bg-white/10 hover:bg-[#08B7B0] flex items-center justify-center transition-colors"
                >
                  <Twitter className="w-4 h-4" />
                </a>
              )}
              {social.linkedin && (
                <a
                  href={social.linkedin}
                  target="_blank"
                  rel="noreferrer"
                  aria-label="LinkedIn"
                  className="w-9 h-9 rounded-lg bg-white/10 hover:bg-[#08B7B0] flex items-center justify-center transition-colors"
                >
                  <Linkedin className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          {/* Platform Links */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#F5B82E] mb-4">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li><Link to="/courses" className="hover:text-white transition-colors">Explore Courses</Link></li>
              <li><Link to="/assessments" className="hover:text-white transition-colors">WASSCE Assessments</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About ESNEX</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact Support</Link></li>
              <li><Link to="/register" rel="nofollow" className="hover:text-white transition-colors">Create Student Account</Link></li>
            </ul>
          </div>

          {/* Core Subjects */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#F5B82E] mb-4">
              Popular Subjects
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li><Link to="/courses?category=English" className="hover:text-white transition-colors">English Language</Link></li>
              <li><Link to="/courses?category=Mathematics" className="hover:text-white transition-colors">Mathematics</Link></li>
              <li><Link to="/courses?category=Science" className="hover:text-white transition-colors">Science &amp; Biology</Link></li>
              <li><Link to="/courses?category=Physics" className="hover:text-white transition-colors">Physics &amp; Chemistry</Link></li>
              <li><Link to="/courses?category=Commerce" className="hover:text-white transition-colors">Commerce &amp; Accounting</Link></li>
            </ul>
          </div>

          {/* Contact Info */}
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-[#F5B82E] mb-4">
              Get in Touch
            </h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#08B7B0] shrink-0 mt-0.5" />
                <span>{address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#08B7B0] shrink-0" />
                <a href={`tel:${phone.replace(/\s+/g, "")}`} className="hover:text-white transition-colors">
                  {phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#08B7B0] shrink-0" />
                <a href={`mailto:${email}`} className="hover:text-white transition-colors break-all">
                  {email}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-300">
          <p>{footerData.text || "© 2026 ESNEX Technologies Learning Platform. All rights reserved."}</p>
          <div className="flex items-center gap-5">
            <Link to="/about" className="hover:text-white transition-colors">Mission &amp; Quality</Link>
            <Link to="/contact" className="hover:text-white transition-colors">Help Center</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
