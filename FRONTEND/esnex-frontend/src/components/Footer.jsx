import { Link } from "react-router-dom";
import { GraduationCap, Mail, Phone, MapPin, Facebook, Twitter, Linkedin } from "lucide-react";

export default function Footer({ homepage }) {
  const footerData = homepage?.footer || {};
  const contactData = homepage?.contact || {};

  const email = contactData.email || footerData.email || "esnexhelpdesk@gmail.com";
  const phone = contactData.phone || footerData.phone || "+220 123 4567";
  const address =
    (contactData.location || footerData.address || "Banjul, The Gambia").replace(/\n/g, ", ");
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
              <li><Link to="/register" className="hover:text-white transition-colors">Create Student Account</Link></li>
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
