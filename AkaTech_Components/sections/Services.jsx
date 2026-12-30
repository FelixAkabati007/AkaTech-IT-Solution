import { SERVICES } from "@lib/data";

export const Services = () => {
  const flagshipServices = SERVICES.filter((_, idx) => idx === 0 || idx === 2);
  const coreServices = SERVICES.filter((_, idx) => idx !== 0 && idx !== 2);

  return (
    <section
      id="services"
      className="deferred-section py-16 md:py-24 bg-white/95 dark:bg-[#070709]/90 relative transition-colors duration-300"
    >
      <div className="container mx-auto px-4 relative z-10 max-w-6xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 md:mb-16">
          <div>
            <span className="text-akatech-gold text-xs font-bold tracking-[0.2em] uppercase mb-3 block">
              What We Engineer
            </span>
            <h2 className="text-3xl md:text-4xl font-serif text-gray-900 dark:text-white transition-colors duration-300">
              Built for Ghanaian Growth
            </h2>
            <div className="w-20 h-1 bg-gold-gradient mt-4"></div>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 max-w-md leading-relaxed">
            From Accra startups to multi-branch retail &amp; hospitality enterprises in Kumasi, every platform ships fast, mobile-first, and ready for MTN MoMo &amp; Paystack.
          </p>
        </div>

        {/* Flagship Bento Row */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          {flagshipServices.map((service, idx) => (
            <div
              key={service.title}
              className="group p-7 md:p-9 border border-akatech-gold/30 bg-gradient-to-br from-white via-white to-amber-50/40 dark:from-akatech-card dark:via-akatech-card dark:to-akatech-gold/5 hover:border-akatech-gold transition-all duration-300 hover:-translate-y-1.5 relative overflow-hidden shadow-lg dark:shadow-none rounded-2xl"
            >
              <div className="absolute top-0 left-0 w-full h-1 bg-gold-gradient"></div>
              <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div className="w-12 h-12 rounded-xl bg-akatech-gold/15 border border-akatech-gold/30 flex items-center justify-center text-akatech-gold">
                  <service.icon size={26} strokeWidth={1.75} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold tracking-wider uppercase px-2.5 py-1 rounded-full bg-akatech-gold text-black">
                    {idx === 0 ? "Most Requested" : "MoMo Ready"}
                  </span>
                  {service.target && (
                    <span className="text-[10px] font-semibold tracking-wider uppercase px-2.5 py-1 rounded-full bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-300">
                      {service.target}
                    </span>
                  )}
                </div>
              </div>
              <h3 className="text-xl md:text-2xl font-serif text-gray-900 dark:text-white mb-3 group-hover:text-akatech-gold transition-colors duration-300">
                {service.title}
              </h3>
              <p className="text-gray-600 dark:text-gray-400 text-sm leading-relaxed">
                {service.desc}
              </p>
            </div>
          ))}
        </div>

        {/* Supporting Capabilities Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {coreServices.map((service) => (
            <div
              key={service.title}
              className="group p-6 border border-gray-200/80 dark:border-white/10 bg-white dark:bg-akatech-dark hover:border-akatech-gold/50 transition-all duration-300 hover:-translate-y-1.5 relative overflow-hidden shadow-md dark:shadow-none rounded-2xl flex flex-col"
            >
              <div className="absolute top-0 left-0 w-full h-0.5 bg-gold-gradient transform -translate-x-full group-hover:translate-x-0 transition-transform duration-500"></div>
              <div className="mb-4 flex items-center justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-akatech-gold/10 text-akatech-gold flex items-center justify-center shrink-0">
                  <service.icon size={22} strokeWidth={1.6} />
                </div>
              </div>
              {service.target && (
                <span className="inline-block self-start text-[9px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-akatech-gold/10 text-akatech-gold border border-akatech-gold/20 mb-2.5">
                  {service.target}
                </span>
              )}
              <h3 className="text-lg font-serif text-gray-900 dark:text-white mb-2.5 group-hover:text-akatech-gold transition-colors duration-300">
                {service.title}
              </h3>
              <p className="text-gray-600 dark:text-gray-400 text-xs leading-relaxed flex-1">
                {service.desc}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
