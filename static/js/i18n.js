/* =========================================================
   VX Simulator — English / Arabic language switcher
   ---------------------------------------------------------
   How it works
   * Text nodes are translated in place. The page structure, ids and
     classes are never changed, so the simulation scripts keep working.
   * A MutationObserver translates text the simulations write later
     (e.g. "Pause" / "Start" button states, "Weight 2", status labels).
   * In Arabic the page is mirrored (html dir="rtl"): text sits on the
     right and pictures on the left. Simulation canvases, SVG drawings,
     sliders, the periodic table and formulas stay left-to-right (CSS).
   * Formulas, chemical symbols, numbers and units are kept left-to-right
     with Unicode isolates (LRI … PDI) so they never scramble.
   ========================================================= */
(function () {
    const STORAGE_KEY = 'vx-lang';
    const LRI = '⁦';
    const PDI = '⁩';
    const L = s => LRI + s + PDI;           // keep a fragment left-to-right

    // ---------- Keyed strings (elements marked with data-i18n / data-i18n-html)
    const KEYED = {
        'hero.title': `منصة <span class="gradient-text">VX</span> للمحاكاة العلمية`,
        'sim.projectile.desc': 'دراسة الحركة في بُعدين عبر تغيير زاوية الإطلاق والسرعة الابتدائية وارتفاع الإطلاق وتسارع الجاذبية، ثم مقارنة المدى وأقصى ارتفاع وزمن التحليق المقيسة بالقيم النظرية.',
        'sim.force.desc': 'تطبيق قوى على جسم أو أكثر فوق سطح قابل لتغيير الميل ومعامل الاحتكاك، وتحليل القوة المحصلة والتسارع ومخطط الجسم الحر في ضوء قوانين نيوتن للحركة.',
        'sim.pendulum.desc': `دراسة الحركة الدورية بتغيير طول الخيط وزاوية الإفلات وشدة مجال الجاذبية والتخامد، واختبار علاقة الزوايا الصغيرة ${L('T = 2π√(L/g)')} مقابل الزمن الدوري المرصود.`,
        'sim.torque.desc': `وضع كتل على مسافات محددة من محور دوران قابل للتحريك لدراسة عزم القوة واستنتاج شرط الاتزان الدوراني ${L('Στ = 0')}.`,
        'sim.collision.desc': 'نمذجة التصادمات في بُعد واحد وبُعدين مع معامل ارتداد متغير، للتحقق من حفظ كمية الحركة الخطية وتحديد مقدار الطاقة الحركية المحفوظة أو المفقودة.',
        'sim.waves.desc': 'تراكب موجات صادرة عن ما يصل إلى أربعة مصادر مترابطة لرصد التداخل البنّاء والهدّام، وربط التردد والطول الموجي والمسافة بين المصادر بالنمط الناتج.',
        'sim.capacitor.desc': `رصد الشحن والتفريغ الأُسّي لمكثف عبر مقاومة، وتحديد الثابت الزمني ${L('τ = RC')} من منحنى الجهد مع الزمن.`,
        'sim.gaslaws.desc': `استكشاف معادلة الغاز المثالي ${L('PV = nRT')} باستخدام نموذج جسيمي حركي، مع تثبيت بعض المتغيرات للتحقق من قوانين بويل وشارل وجاي-لوساك، ومقارنة سلوك الغاز المثالي بالغاز الحقيقي.`,
        'sim.ballistic.desc': `إطلاق رصاصة نحو قطعة خشبية معلّقة وقياس الارتفاع الذي تصعد إليه، ثم الجمع بين حفظ كمية الحركة في التصادم وحفظ الطاقة الميكانيكية في التأرجح لإيجاد سرعة الرصاصة ${L('v = (m + M)√(2gh) / m')}.`,
        'sim.electrostatics.desc': `شحن ساق بالدلك، ومشاهدة حركة الإلكترونات في الكشّاف الكهربائي أثناء الشحن بالتوصيل والحث والتأريض، وقياس القوة بين كرتين مشحونتين للتحقق من قانون كولوم ${L('F = kq₁q₂/r²')}.`,
        'sim.work.desc': `سحب صندوق بحبل مائل أو إطلاقه بنابض، ومشاهدة كيف يساوي مجموع الشغل الذي تبذله القوى التغيّر في الطاقة الحركية، مع رسم منحنيي القوة-الإزاحة والقدرة-الزمن مباشرةً ${L('W = Fd cosθ')}.`,
        'sim.coaster.desc': 'تشكيل مسار أفعوانية بسحب تلالها، ومشاهدة تبادل الطاقة الحركية وطاقة الوضع، ثم تشغيل الاحتكاك لرؤية تحوّل الطاقة الميكانيكية إلى حرارة، وقراءة نقاط الانعكاس من منحنى طاقة الوضع U(x).',
        'sim.photoelectric.desc': `تسليط ضوء بأي طول موجي على فلز ومشاهدة تحرر الإلكترونات، وإيجاد التردد الحرج وجهد الإيقاف، والتحقق من معادلة أينشتاين ${L('KEmax = hf − φ')}.`,
        'sim.induction.desc': `تحريك مغناطيس عبر ملف ومشاهدة التدفق المغناطيسي المتغيّر وهو يستحث تيارًا، مع رؤية قانون فاراداي ${L('ε = −N ΔΦ/Δt')} في منحنيات مباشرة، وقانون لنز في اتجاه التيار.`,
        'sim.refraction.desc': `توجيه شعاع ليزر عبر الحد الفاصل بين مادتين، وقياس الزوايا للتحقق من قانون سنل، ومشاهدة تباطؤ الضوء وقصر طوله الموجي، وإيجاد الزاوية الحرجة للانعكاس الكلي الداخلي.`,
        'sim.rates.desc': `مشاهدة جسيمات المتفاعلات وهي تتصادم: لا تتفاعل إلا التصادمات التي طاقتها لا تقل عن طاقة التنشيط. غيّر درجة الحرارة والتركيز وأضف عاملًا مساعدًا، وافهم سبب تغيّر السرعة من منحنى ماكسويل-بولتزمان.`,
        'sim.equilibrium.desc': `إخلال اتزان ${L('NO₂')} البني ⇌ ${L('N₂O₄')} عديم اللون بالتسخين أو التبريد أو الضغط أو إضافة الغاز ومشاهدة إزاحته، ومقارنة ${L('Q')} بـ ${L('K')} ورؤية المعدلين الأمامي والعكسي يتساويان من جديد.`,
        'sim.galvanic.desc': `بناء خلية من فلزين في محلولي أملاحهما تصل بينهما قنطرة ملحية، ومشاهدة سريان الإلكترونات من المصعد إلى المهبط وذوبان المصعد وترسب الفلز على المهبط، وحساب ${L('E°cell')} من جهود الاختزال القياسية.`,
        'sim.flametest.desc': `وضع حلقة من ملح فلز في لهب بنزن وتحديد الفلز من لونه، ومشاهدة الإلكترونات وهي تنتقل إلى مستويات طاقة أعلى ثم تعود مطلقةً فوتونات ${L('E = hc/λ')}، وقراءة طيف الخطوط لكل عنصر.`,
        'sim.calorimetry.desc': `إسقاط فلز ساخن في مسعر كوب القهوة ومشاهدة تساوي درجتي الحرارة، واستخدام ${L('q = mcΔT')} ومبدأ «الحرارة المفقودة = الحرارة المكتسبة» لإيجاد الحرارة النوعية للفلز وتمييز عيّنة مجهولة.`,
        'sim.titration.desc': `معايرة حمض قوي أو ضعيف بمحلول هيدروكسيد الصوديوم من السحاحة، ومراقبة تغيّر لون الكاشف عند نقطة النهاية، واستخدام منحنى المعايرة والعلاقة ${L('MₐVₐ = MbVb')} لتحديد تركيز الحمض.`,
        // Landing and catalogue headlines (keep their two-tone spans)
        'landing.title': `لا تكتفِ بالقراءة عن العلم. <span class="accent">ادخله.</span>`,
        'landing.final': `لا تكتفِ بالقراءة عن العلم. <span class="accent-light">ادخله.</span>`,
        'lab.title': `اختر تجربة. <span class="soft">ثم غيّر كل شيء.</span>`,
    };

    // ---------- Exact text matches (whitespace-normalised English → Arabic)
    const DICT = {
        // Brand, navigation, home, footer, 404
        'VX Simulator': 'منصة VX للمحاكاة العلمية',
        'Mechanics': 'الميكانيكا',
        'Waves': 'الموجات',
        'Electricity': 'الكهرباء',
        'Thermodynamics': 'الديناميكا الحرارية',
        'Toggle colour theme': 'تبديل المظهر',
        'Switch language': 'تبديل اللغة',
        'Grade 11 Virtual Physics Laboratory': 'مختبر فيزياء افتراضي للصف الحادي عشر',
        'An interactive laboratory of eight core curriculum experiments in mechanics, waves, electricity and thermodynamics. Adjust the variables, observe the outcome, and compare your measurements with the governing equations.':
            'مختبر تفاعلي يضم ثماني تجارب أساسية من المنهج في الميكانيكا والموجات والكهرباء والديناميكا الحرارية. غيّر المتغيرات، ولاحظ النتائج، وقارن قياساتك بالمعادلات الحاكمة.',
        'Project Credit': 'إعداد',
        'Yaman and Mohammad STEM Project': 'مشروع STEM — يمان ومحمد',
        'Browse Experiments': 'استعراض التجارب',
        'Pick an experiment and try it!': 'اختر تجربة وجرّبها بنفسك!',
        'Experiments': 'التجارب',
        'All Experiments': 'كل التجارب',
        'Open experiment': 'افتح التجربة',
        'VX Simulator · Yaman and Mohammad STEM Project': 'VX Simulator · مشروع STEM — يمان ومحمد',
        'Simulation engine adapted from the open-source': 'محرك المحاكاة مقتبس من محاكي الفيزياء مفتوح المصدر',
        'physics simulator by Saurabh Tiwari.': 'من تطوير Saurabh Tiwari.',
        'Error 404': `خطأ ${L('404')}`,
        'Lost in': 'تائه في',
        'space': 'الفضاء',
        'The page you are looking for does not exist or has been moved.': 'الصفحة التي تبحث عنها غير موجودة أو تم نقلها.',
        'Back to Home': 'العودة إلى الرئيسية',

        // Simulation names and page headings
        'Projectile Motion': 'حركة المقذوفات',
        'Force Engine': 'محرك القوى',
        'Pendulum': 'البندول',
        'Torque & Rotational Equilibrium': 'العزم والاتزان الدوراني',
        'Collision Simulation': 'محاكاة التصادم',
        'Wave Interference': 'تداخل الموجات',
        'RC Circuits': 'دوائر RC',
        'Gas Laws': 'قوانين الغازات',
        'Projectile Motion Simulator': 'محاكي حركة المقذوفات',
        'Force Simulator': 'محاكي القوى',
        'Pendulum Simulator': 'محاكي البندول',
        'Collision Simulator': 'محاكي التصادم',
        'RC Circuit Simulator': 'محاكي دائرة RC',
        'Gas Laws Visualizer': 'عارض قوانين الغازات',
        'Acid–Base Titration': 'المعايرة الحمضية القاعدية',
        'Ballistic Pendulum': 'البندول القذفي',
        'Energy Roller Coaster': 'أفعوانية الطاقة',
        'Roller Coaster Simulator': 'محاكي الأفعوانية',
        'Energy roller coaster': 'أفعوانية الطاقة',
        'Work, Energy & Power': 'الشغل والطاقة والقدرة',
        'Work and Energy Simulator': 'محاكي الشغل والطاقة',
        'Work, energy and power': 'الشغل والطاقة والقدرة',
        'Static Electricity': 'الكهرباء الساكنة',
        'Static Electricity Lab': 'مختبر الكهرباء الساكنة',
        'Static electricity': 'الكهرباء الساكنة',
        'Ballistic Pendulum Simulator': 'محاكي البندول القذفي',
        'Ballistic pendulum': 'البندول القذفي',
        'Acids & Bases': 'الأحماض والقواعد',
        'Titration Simulator': 'محاكي المعايرة',
        'Acid–base titration': 'المعايرة الحمضية القاعدية',

        // Loading screens
        'Preparing projectile motion experiment…': 'جارٍ تحضير تجربة حركة المقذوفات…',
        'Preparing force experiment…': 'جارٍ تحضير تجربة القوى…',
        'Preparing pendulum experiment…': 'جارٍ تحضير تجربة البندول…',
        'Preparing torque experiment…': 'جارٍ تحضير تجربة العزم…',
        'Preparing collision experiment…': 'جارٍ تحضير تجربة التصادم…',
        'Preparing wave interference experiment…': 'جارٍ تحضير تجربة تداخل الموجات…',
        'Preparing RC circuit experiment…': 'جارٍ تحضير تجربة دائرة RC…',
        'Preparing gas laws experiment…': 'جارٍ تحضير تجربة قوانين الغازات…',
        'Preparing static electricity experiment…': 'جارٍ تحضير تجربة الكهرباء الساكنة…',
        'Preparing work and energy experiment…': 'جارٍ تحضير تجربة الشغل والطاقة…',
        'Preparing roller coaster experiment…': 'جارٍ تحضير تجربة الأفعوانية…',
        'Preparing ballistic pendulum experiment…': 'جارٍ تحضير تجربة البندول القذفي…',
        'Preparing titration experiment…': 'جارٍ تحضير تجربة المعايرة…',

        // AI Lab Tutor widget
        'AI Lab Tutor': 'المساعد العلمي الذكي',
        'Quick questions': 'أسئلة سريعة',
        'Explain the main law of this experiment': 'اشرح القانون الأساسي للتجربة',
        'What happens when I change the variables?': 'ماذا يحدث عند تغيير المتغيرات؟',
        'Real-world applications of this experiment': 'تطبيقات التجربة في الواقع',
        'Ask about this experiment…': 'اسأل عن هذه التجربة…',
        'Send': 'إرسال',
        'Close': 'إغلاق',
        "Hi! I'm your AI Lab Tutor. Ask me about the science and equations behind this experiment — I can see the values currently set on your controls.":
            'مرحبًا! أنا مساعدك العلمي الذكي. اسألني عن العلوم والمعادلات وراء هذه التجربة، فأنا أرى القيم المضبوطة حاليًا في أدوات التحكم.',
        'Answers are AI-generated — check important results against your textbook.':
            'الإجابات مُولَّدة بالذكاء الاصطناعي، فتحقّق من النتائج المهمة في كتابك المدرسي.',

        // Shared controls
        'Controls': 'أدوات التحكم',
        'Zoom In': 'تكبير',
        'Zoom Out': 'تصغير',
        'Reset View': 'إعادة ضبط العرض',
        'Launch': 'إطلاق',
        'Reset': 'إعادة الضبط',
        'Start': 'تشغيل',
        'Play': 'تشغيل',
        'Pause': 'إيقاف مؤقت',
        'Simulate': 'محاكاة',
        'Release': 'إفلات',
        'Statistics': 'الإحصاءات',
        'Tip': 'نصيحة',
        'Tip:': 'نصيحة:',
        'Physics Tips': 'نصائح فيزيائية',
        'Mass': 'الكتلة',
        'Gravity': 'تسارع الجاذبية',
        'Angle': 'الزاوية',
        'Energy': 'الطاقة',
        'Acceleration': 'التسارع',
        'Show Graphs': 'إظهار الرسوم البيانية',
        'Show Velocity Vectors': 'إظهار متجهات السرعة',

        // Projectile
        'Angle Unit': 'وحدة الزاوية',
        'Degrees': 'الدرجات',
        'Radians': 'الراديان',
        'Launch Angle': 'زاوية الإطلاق',
        'Initial Velocity': 'السرعة الابتدائية',
        'Initial Height': 'الارتفاع الابتدائي',
        'Max Height': 'أقصى ارتفاع',
        'Range': 'المدى الأفقي',
        'Time of Flight': 'زمن التحليق',
        'Current Height': 'الارتفاع الحالي',

        // Force
        'Add Another Block': 'إضافة جسم آخر',
        'Add Block': 'إضافة جسم',
        'Coefficient of Friction': 'معامل الاحتكاك',
        'Surface Angle': 'زاوية ميل السطح',
        'Applied Forces': 'القوى المؤثرة',
        'Add Force': 'إضافة قوة',
        'Net Force Analysis': 'تحليل القوة المحصلة',
        'Net Force X': `محصلة القوى على ${L('X')}`,
        'Net Force Y': `محصلة القوى على ${L('Y')}`,
        'Net Magnitude': 'مقدار المحصلة',
        'Magnitude': 'المقدار',

        // Pendulum
        'Initial Angle': 'الزاوية الابتدائية',
        'Length': 'الطول',
        'Bob Mass': 'كتلة الثقل',
        'Damping Factor': 'معامل التخامد',
        'Physics Data': 'البيانات الفيزيائية',
        'Period': 'الزمن الدوري',
        'Frequency': 'التردد',
        'Current Angle': 'الزاوية الحالية',
        'Angular Velocity': 'السرعة الزاوية',
        'Click and drag the bob to set a custom starting position!': 'انقر واسحب الثقل لتحديد موضع بداية مخصص!',

        // Torque
        'Beam Length': 'طول العارضة',
        'Pivot Position': 'موضع محور الدوران',
        'Position': 'الموضع',
        'Center': 'المنتصف',
        'Left': 'اليسار',
        'Right': 'اليمين',
        'Left of Center': 'يسار المنتصف',
        'Right of Center': 'يمين المنتصف',
        'Weights': 'الأثقال',
        'Add Weight': 'إضافة ثقل',
        'Torque Analysis': 'تحليل العزم',
        'Clockwise Torque': 'العزم مع عقارب الساعة',
        'Counter-Clockwise': 'العزم عكس عقارب الساعة',
        'Net Torque': 'العزم المحصل',
        'Status': 'الحالة',
        'Balanced': 'متزن',
        '✓ Balanced': '✓ متزن',
        '✗ Unbalanced': '✗ غير متزن',
        'Torque': 'العزم',
        'Equilibrium:': 'الاتزان:',
        'Clockwise': 'العزوم مع اتجاه عقارب الساعة',
        'torques are negative': 'سالبة',
        'Counter-clockwise': 'والعزوم عكس اتجاه عقارب الساعة',
        'are positive': 'موجبة',
        'Drag weights': 'اسحب الأثقال',
        'to reposition them!': 'لتغيير مواضعها!',

        // Collision
        'Total Momentum': 'كمية الحركة الكلية',
        'Total Kinetic Energy': 'الطاقة الحركية الكلية',
        'Simulation Mode': 'نمط المحاكاة',
        '1D Collision': 'تصادم أحادي البعد',
        '2D Collision': 'تصادم ثنائي البعد',
        'Coefficient of Restitution': 'معامل الارتداد',
        'Velocity X': `السرعة على ${L('X')}`,
        'Velocity Y': `السرعة على ${L('Y')}`,
        'Ball Color': 'لون الكرة',
        'Show Trails': 'إظهار المسارات',
        'Before Collision': 'قبل التصادم',
        'After Collision': 'بعد التصادم',
        'Total KE': 'الطاقة الحركية الكلية',
        'Energy Lost': 'الطاقة المفقودة',
        'Drag balls': 'اسحب الكرات',
        'to reposition them': 'لتغيير مواضعها',
        ': Perfectly elastic (KE conserved)': ': مرن تمامًا (تُحفظ الطاقة الحركية)',
        ': Perfectly inelastic (balls stick)': ': عديم المرونة تمامًا (تلتحم الكرتان)',
        'Momentum': 'كمية الحركة',
        'is always conserved!': 'محفوظة دائمًا!',

        // Waves
        'Number of Sources': 'عدد المصادر',
        'Single Source': 'مصدر واحد',
        'Two Sources': 'مصدران',
        'Three Sources': 'ثلاثة مصادر',
        'Four Sources': 'أربعة مصادر',
        'Wave Type': 'نوع الموجة',
        'Water Waves': 'موجات الماء',
        'Sound Waves': 'موجات الصوت',
        'Light Waves': 'موجات الضوء',
        'Wavelength': 'الطول الموجي',
        'Amplitude': 'السعة',
        'Source Separation': 'المسافة بين المصدرين',
        'Show Wavefronts': 'إظهار جبهات الموجة',
        'Show Sources': 'إظهار المصادر',
        'Show Interference Pattern': 'إظهار نمط التداخل',
        'Wave Properties': 'خصائص الموجة',
        'Wave Speed': 'سرعة الموجة',
        'Active Sources': 'المصادر النشطة',
        'Wave Physics': 'فيزياء الموجات',
        'Constructive:': 'التداخل البنّاء:',
        'Waves in phase add up': 'الموجات المتفقة في الطور تتجمّع',
        'Destructive:': 'التداخل الهدّام:',
        'Waves out of phase cancel': 'الموجات المتعاكسة في الطور يلغي بعضها بعضًا',
        '(speed = frequency × wavelength)': '(السرعة = التردد × الطول الموجي)',
        'Click': 'انقر',
        'to add/move wave sources!': 'لإضافة مصادر الموجات أو تحريكها!',

        // RC circuit
        'Capacitor Voltage': 'جهد المكثف',
        'Current': 'التيار',
        'Circuit Mode': 'وضع الدائرة',
        'Charging': 'شحن',
        'Discharging': 'تفريغ',
        'Voltage': 'الجهد',
        'Resistance': 'المقاومة',
        'Capacitance': 'السعة الكهربائية',
        'Show Current Flow': 'إظهار سريان التيار',
        'Show Equations': 'إظهار المعادلات',
        'Circuit Equations': 'معادلات الدائرة',
        'Circuit Properties': 'خصائص الدائرة',
        'Time Constant': 'الثابت الزمني',
        'Charge Stored': 'الشحنة المخزنة',
        'Power Dissipated': 'القدرة المبددة',
        'Circuit Tips': 'نصائح حول الدائرة',
        '- Time constant in seconds': '— الثابت الزمني بالثواني',
        'Charging:': 'الشحن:',
        'Discharging:': 'التفريغ:',
        'At': 'عند',
        ': 63% charged/discharged': `: يكتمل الشحن/التفريغ بنسبة ${L('63%')}`,
        ': ~99% complete!': `: يكتمل بنسبة ${L('99%')} تقريبًا!`,

        // Gas laws
        'Pressure': 'الضغط',
        'Volume': 'الحجم',
        'Temperature': 'درجة الحرارة',
        'Moles': 'عدد المولات',
        'Avg Speed': 'متوسط السرعة',
        'Drag the container edges to change the volume.': 'اسحب حواف الوعاء لتغيير الحجم.',
        'Gas Model': 'نموذج الغاز',
        'Ideal Gas': 'غاز مثالي',
        'Van der Waals': 'فان دير فالس',
        'Gas Type': 'نوع الغاز',
        'Volume (L) - Drag Container Walls': `الحجم ${L('(L)')} — اسحب جدران الوعاء`,
        'Number of Moles': 'عدد المولات',
        'Particle Count': 'عدد الجسيمات',
        'Show Particle Trails': 'إظهار مسارات الجسيمات',
        'Show Speed Distribution': 'إظهار توزيع السرعات',
        'Show Collision Effects': 'إظهار آثار التصادم',
        'Color by Speed': 'التلوين حسب السرعة',
        'Pause Simulation': 'إيقاف المحاكاة مؤقتًا',
        'Resume Simulation': 'استئناف المحاكاة',
        'Heat Gas': 'تسخين الغاز',
        'Cool Gas': 'تبريد الغاز',
        'Gas Properties': 'خصائص الغاز',
        'Density': 'الكثافة',
        'RMS Speed': 'جذر متوسط مربع السرعة',
        'Kinetic Energy': 'الطاقة الحركية',
        'Mean Free Path': 'متوسط المسار الحر',
        'Collision Rate': 'معدل التصادم',
        'Ideal Gas Law:': 'قانون الغاز المثالي:',
        'Van der Waals:': 'معادلة فان دير فالس:',
        'RMS Speed:': 'جذر متوسط مربع السرعة:',
        'Drag the container walls to change volume!': 'اسحب جدران الوعاء لتغيير الحجم!',
        'Low Temp': 'حرارة منخفضة',
        'Room Temp': 'حرارة الغرفة',
        'High Temp': 'حرارة مرتفعة',
        'Compress Gas': 'ضغط الغاز',
        'Expand Gas': 'تمديد الغاز',
        'Real Gas Demo': 'عرض الغاز الحقيقي',

        // ---------- Site navigation and footer
        'Physics': 'الفيزياء',
        'Chemistry': 'الكيمياء',
        'Elements': 'العناصر',
        'Enter the lab': 'ادخل المختبر',
        'The Lab': 'المختبر',
        'Exit the lab': 'اخرج من المختبر',
        'Physics and chemistry simulations you can step inside.': 'محاكاة للفيزياء والكيمياء تستطيع الدخول إليها.',
        'Periodic table': 'الجدول الدوري',
        'Gas laws': 'قوانين الغازات',
        'All experiments': 'كل التجارب',
        'The simple pendulum': 'البندول البسيط',
        '© 2026 VX Simulator · Yaman and Mohammad STEM Project': `© ${L('2026')} منصة VX للمحاكاة العلمية · مشروع STEM — يمان ومحمد`,
        'Simulation engine adapted from the open-source Ziks physics simulator by Saurabh Tiwari.': `محرك المحاكاة مقتبس من محاكي الفيزياء مفتوح المصدر ${L('Ziks')} من تطوير ${L('Saurabh Tiwari')}.`,

        // ---------- Landing page
        'Physics & chemistry · simulated in real time': 'فيزياء وكيمياء · محاكاة في الزمن الحقيقي',
        'VX Simulator is a laboratory you can step inside: live simulations of the laws of nature, built to be pushed, tested and taken apart.':
            'منصة VX مختبر تستطيع الدخول إليه: محاكاة حيّة لقوانين الطبيعة صُمّمت لتدفعها وتختبرها وتفككها.',
        'Begin the journey': 'ابدأ الرحلة',
        'Explore the elements': 'استكشف العناصر',
        'Project credit': 'إعداد',
        '6 protons': `${L('6')} بروتونات`,
        '6 neutrons': `${L('6')} نيوترونات`,
        '6 electrons': `${L('6')} إلكترونات`,
        'Scroll to enter': 'مرّر للدخول',
        '01 · The idea': `${L('01')} · الفكرة`,
        'Every law of nature is an experiment waiting for a pair of hands.': 'كل قانون في الطبيعة تجربة تنتظر يدين تخوضانها.',
        'We built the laboratory and left the doors open.': 'بنينا المختبر وتركنا أبوابه مفتوحة.',
        'Manipulate': 'تحكّم',
        'Observe': 'لاحظ',
        'Understand': 'افهم',
        'Drag a variable (length, angle, temperature, frequency) and watch the system answer instantly.':
            'اسحب متغيرًا (الطول، الزاوية، درجة الحرارة، التردد) وشاهد النظام يستجيب فورًا.',
        'Every frame is computed from first principles, so what you see is what the physics actually does.':
            'كل إطار يُحسب من المبادئ الأساسية، فما تراه هو ما تفعله الفيزياء فعلًا.',
        'Each result is tied to the equation behind it, and an AI tutor is ready to explain every symbol.':
            'كل نتيجة مرتبطة بالمعادلة التي تقف خلفها، ومساعد ذكي جاهز لشرح كل رمز.',
        'Laboratory 01': `المختبر ${L('01')}`,
        'Laboratory 02': `المختبر ${L('02')}`,
        'Motion, waves, fields and forces: the rules of how everything moves.': 'الحركة والموجات والمجالات والقوى: قواعد حركة كل شيء.',
        'Gases, elements and the particles that everything is made of.': 'الغازات والعناصر والجسيمات التي يتكوّن منها كل شيء.',
        'Chapter 01 · Physics': `الفصل ${L('01')} · الفيزياء`,
        'The forces are invisible.': 'القوى غير مرئية.',
        'Until now.': 'حتى الآن.',
        "Electric field lines traced live from Coulomb's law. Drag the charges, swap their signs and watch space reorganise itself around them.":
            'خطوط المجال الكهربائي تُرسم لحظيًا من قانون كولوم. اسحب الشحنات وبدّل إشاراتها، وشاهد الفضاء يعيد ترتيب نفسه حولها.',
        'Opposite charges': 'شحنات مختلفة',
        'Like charges': 'شحنات متشابهة',
        "Coulomb's law": 'قانون كولوم',
        'Experiment 01 · Mechanics': `التجربة ${L('01')} · الميكانيكا`,
        'Solved live with fourth-order Runge–Kutta integration. Change the planet, the length or the release angle: the period is calculated, never animated.':
            'تُحلّ لحظيًا بطريقة رونغ-كوتا من الرتبة الرابعة. غيّر الكوكب أو الطول أو زاوية الإفلات: الزمن الدوري يُحسب ولا يُرسم مسبقًا.',
        'Moon': 'القمر',
        'Earth': 'الأرض',
        'Jupiter': 'المشتري',
        'Release angle': 'زاوية الإفلات',
        'Air damping': 'مقاومة الهواء',
        'Period · measured': 'الزمن الدوري · المقيس',
        'Period · theory': 'الزمن الدوري · النظري',
        'Difference': 'الفرق',
        'Release from θ₀': `أفلِت من ${L('θ₀')}`,
        'Open the full lab': 'افتح المختبر الكامل',
        'Chapter 02 · The elements': `الفصل ${L('02')} · العناصر`,
        'Every element.': 'كل عنصر.',
        'One living table.': 'جدول واحد حيّ.',
        'All 118 known elements, arranged by atomic number and electron structure. Point at any element to bring it forward.':
            `العناصر المعروفة كلها (${L('118')} عنصرًا) مرتبة حسب العدد الذري والتركيب الإلكتروني. أشر إلى أي عنصر لإبرازه.`,
        'All': 'الكل',
        'Metals': 'الفلزات',
        'Metalloids': 'أشباه الفلزات',
        'Nonmetals': 'اللافلزات',
        'Noble gases': 'الغازات النبيلة',
        'The laboratory is open': 'المختبر مفتوح',
        'Interact with it. Question it. Then understand it, for good.': 'تفاعل معه. اسأله. ثم افهمه إلى الأبد.',
        'Interactive electric field. Drag the two charges.': 'مجال كهربائي تفاعلي. اسحب الشحنتين.',
        'Live pendulum simulation': 'محاكاة حيّة للبندول',
        'Charge signs': 'إشارات الشحنات',
        'Planet': 'الكوكب',
        'Filter elements': 'تصفية العناصر',
        'Error 404': `خطأ ${L('404')}`,
        'Lost in': 'تائه في',
        'space.': 'الفضاء.',

        // ---------- The Lab (catalogue)
        'Welcome to the lab': 'مرحبًا بك في المختبر',
        'Every experiment is a live simulation. Pick one, take hold of its variables and watch the laws of nature answer in real time.':
            'كل تجربة محاكاة حيّة. اختر واحدة، وتحكّم في متغيراتها، وشاهد قوانين الطبيعة تستجيب في الزمن الحقيقي.',
        'Search experiments, variables or equations': 'ابحث في التجارب أو المتغيرات أو المعادلات',
        'Filter by subject': 'تصفية حسب المادة',
        'Level': 'المستوى',
        'All levels': 'كل المستويات',
        'Foundation': 'تأسيسي',
        'Intermediate': 'متوسط',
        'Advanced': 'متقدم',
        'You control': 'أنت تتحكم في',
        'No experiment matches your search.': 'لا توجد تجربة تطابق بحثك.',
        'Simulated, not animated.': 'محاكاة حقيقية، لا رسوم متحركة.',

        // ---------- Lab page: header, tabs, notebook, theory, graphs
        'Share': 'مشاركة',
        'Notebook': 'الدفتر',
        'Theory': 'النظرية',
        'Lab panels': 'لوحات المختبر',
        'Hypothesis': 'الفرضية',
        'Trials': 'المحاولات',
        'Conclusion': 'الاستنتاج',
        'Write your prediction…': 'اكتب توقعك…',
        'Write a prediction before you record a trial.': 'اكتب توقعك قبل تسجيل أي محاولة.',
        'Record trial': 'سجّل محاولة',
        'Clear': 'مسح',
        'No trials yet. Set the controls, run the experiment, then record a trial.': 'لا توجد محاولات بعد. اضبط أدوات التحكم وشغّل التجربة ثم سجّل محاولة.',
        'What did changing one variable do to the result?': 'ماذا فعل تغيير متغير واحد بالنتيجة؟',
        'Write your conclusion…': 'اكتب استنتاجك…',
        'Your notebook is saved on this device.': 'يُحفظ دفترك على هذا الجهاز.',
        'Governing law': 'القانون الحاكم',
        'Variables': 'المتغيرات',
        'Try this': 'جرّب هذا',
        'Ask the AI tutor to explain': 'اطلب من المساعد الذكي الشرح',
        'last 10 s': `آخر ${L('10 s')}`,
        'one period': 'دورة واحدة',
        'kinetic': 'حركية',
        'potential': 'كامنة',
        'Phase space': 'فضاء الطور',
        'measured': 'المقيس',
        'theory': 'النظري',

        // Hypothesis questions
        'Predict the range before you launch.': 'توقّع المدى قبل الإطلاق.',
        'Predict the acceleration before you apply the force.': 'توقّع التسارع قبل تطبيق القوة.',
        'Predict the period before you measure it.': 'توقّع الزمن الدوري قبل أن تقيسه.',
        'Predict where the weights must sit for the beam to balance.': 'توقّع أين يجب وضع الأثقال لتتزن العارضة.',
        'Predict the velocities after the collision.': 'توقّع السرعات بعد التصادم.',
        'Predict where the bright and silent bands will appear.': 'توقّع أين ستظهر مناطق التداخل البنّاء والهدّام.',
        'Predict the voltage after one time constant.': 'توقّع الجهد بعد ثابت زمني واحد.',
        'Predict the pressure before you change the volume.': 'توقّع الضغط قبل أن تغيّر الحجم.',

        // Theory: projectile
        'With no air resistance, horizontal and vertical motion are independent. The horizontal velocity stays constant while gravity changes the vertical velocity at a steady rate.':
            'عند إهمال مقاومة الهواء تكون الحركتان الأفقية والرأسية مستقلتين؛ فتبقى السرعة الأفقية ثابتة بينما تغيّر الجاذبية السرعة الرأسية بمعدل ثابت.',
        'On level ground the range is greatest at a 45° launch angle, and complementary angles such as 30° and 60° land at the same point.':
            `على أرض مستوية يكون المدى أكبر ما يمكن عند زاوية إطلاق ${L('45°')}، والزاويتان المتتامتان مثل ${L('30°')} و${L('60°')} تهبطان في النقطة نفسها.`,
        'Launch angle': 'زاوية الإطلاق',
        'Initial velocity': 'السرعة الابتدائية',
        'Launch height': 'ارتفاع الإطلاق',
        'Gravitational acceleration': 'تسارع الجاذبية',
        'Launch at 30° and 60° with the same speed and compare the ranges.': `أطلق بزاويتي ${L('30°')} و${L('60°')} بالسرعة نفسها وقارن المديين.`,
        'Double the initial velocity and check whether the range becomes four times larger.': 'ضاعف السرعة الابتدائية وتحقّق مما إذا كان المدى يصبح أربعة أضعاف.',
        // Theory: force
        "Newton's second law links the net force on a body to its acceleration. Every force acting on the block is shown on the free-body diagram.":
            'يربط قانون نيوتن الثاني القوة المحصلة المؤثرة في الجسم بتسارعه، وتظهر كل قوة تؤثر في الجسم على مخطط الجسم الحر.',
        'Friction opposes the motion and equals μN, where the normal force N falls as the surface angle grows.':
            `يعاكس الاحتكاك الحركة ويساوي ${L('μN')}، وتقل القوة العمودية ${L('N')} كلما زادت زاوية ميل السطح.`,
        'Applied force': 'القوة المؤثرة',
        'Coefficient of friction': 'معامل الاحتكاك',
        'Surface angle': 'زاوية ميل السطح',
        'Increase the surface angle until the block starts to slide.': 'زد زاوية ميل السطح حتى يبدأ الجسم بالانزلاق.',
        'Double the mass with the same applied force and compare the acceleration.': 'ضاعف الكتلة مع إبقاء القوة نفسها وقارن التسارع.',
        // Theory: pendulum
        'For small release angles a simple pendulum swings with a period that depends only on its length and the gravitational field strength, not on its mass.':
            'عند زوايا الإفلات الصغيرة يتأرجح البندول البسيط بزمن دوري يعتمد فقط على طوله وشدة مجال الجاذبية، ولا يعتمد على كتلته.',
        'At larger angles the true period becomes longer than the small-angle formula predicts, and damping slowly removes energy from the swing.':
            'عند الزوايا الكبيرة يصبح الزمن الدوري الفعلي أطول مما تتوقعه علاقة الزوايا الصغيرة، ويستنزف التخامد طاقة التأرجح ببطء.',
        'String length': 'طول الخيط',
        'Bob mass': 'كتلة الثقل',
        'Gravitational field strength': 'شدة مجال الجاذبية',
        'Change the mass and check that the period stays the same.': 'غيّر الكتلة وتحقّق من أن الزمن الدوري يبقى ثابتًا.',
        'Make the string four times longer and see the period double.': 'اجعل الخيط أطول بأربع مرات ولاحظ تضاعف الزمن الدوري.',
        // Theory: torque
        'A torque is the turning effect of a force: the force multiplied by its perpendicular distance from the pivot.':
            'العزم هو الأثر الدوراني للقوة، ويساوي القوة مضروبة في بعدها العمودي عن محور الدوران.',
        'The beam is in rotational equilibrium when the clockwise and anticlockwise torques are equal, so the total torque is zero.':
            'تكون العارضة في اتزان دوراني عندما تتساوى العزوم مع اتجاه دوران عقارب الساعة وعكسه، فيكون العزم الكلي صفرًا.',
        'Mass of each weight': 'كتلة كل ثقل',
        'Distance from the pivot': 'البعد عن محور الدوران',
        'Beam length': 'طول العارضة',
        'Balance a 10 kg weight with a 5 kg weight by changing their distances.': `وازن ثقلًا كتلته ${L('10 kg')} بثقل كتلته ${L('5 kg')} بتغيير بعديهما.`,
        'Move the pivot and find the new balance point.': 'حرّك محور الدوران وابحث عن نقطة الاتزان الجديدة.',
        // Theory: collision
        'In every collision the total momentum of the two balls stays the same, as long as no outside force acts on them.':
            'في كل تصادم تبقى كمية الحركة الكلية للكرتين ثابتة ما دامت لا تؤثر فيهما قوة خارجية.',
        'The coefficient of restitution e decides how much kinetic energy remains: e = 1 is perfectly elastic, while e = 0 makes the balls move together.':
            `يحدد معامل الارتداد ${L('e')} مقدار الطاقة الحركية المتبقية: ${L('e = 1')} تصادم مرن تمامًا، بينما ${L('e = 0')} يجعل الكرتين تتحركان معًا.`,
        'Masses of the balls': 'كتلتا الكرتين',
        'Velocities before impact': 'السرعات قبل التصادم',
        'Coefficient of restitution': 'معامل الارتداد',
        'Collide two equal masses elastically and watch them exchange velocities.': 'صادِم كتلتين متساويتين تصادمًا مرنًا ولاحظ تبادلهما السرعات.',
        'Set e to 0 and measure how much kinetic energy is lost.': `اضبط ${L('e')} على ${L('0')} وقِس مقدار الطاقة الحركية المفقودة.`,
        // Theory: waves
        'Waves from coherent sources add together. Where crests meet crests the interference is constructive; where crests meet troughs it is destructive.':
            'تتراكب الموجات الصادرة عن مصادر مترابطة؛ فحيث تلتقي القمة بالقمة يكون التداخل بنّاءً، وحيث تلتقي القمة بالقاع يكون التداخل هدّامًا.',
        'Bright bands appear where the path difference is a whole number of wavelengths, and silent bands where it is an odd number of half-wavelengths.':
            'تظهر مناطق التقوية حيث يساوي فرق المسار عددًا صحيحًا من الأطوال الموجية، ومناطق الإضعاف حيث يساوي عددًا فرديًا من أنصاف الطول الموجي.',
        'Wavelength': 'الطول الموجي',
        'Number of sources': 'عدد المصادر',
        'Increase the frequency and watch the pattern become finer.': 'زد التردد ولاحظ أن النمط يصبح أدق.',
        'Add a third source and compare the interference pattern.': 'أضف مصدرًا ثالثًا وقارن نمط التداخل.',
        // Theory: capacitor
        'A capacitor charges through a resistor along an exponential curve. The time constant τ = RC is the time it takes to reach about 63% of the supply voltage.':
            `يُشحن المكثف عبر مقاومة وفق منحنى أُسّي، والثابت الزمني ${L('τ = RC')} هو الزمن اللازم ليبلغ نحو ${L('63%')} من جهد المصدر.`,
        'After about five time constants the capacitor is effectively fully charged, and the current has fallen almost to zero.':
            'بعد نحو خمسة ثوابت زمنية يكون المكثف مشحونًا بالكامل تقريبًا، ويكون التيار قد انخفض إلى ما يقارب الصفر.',
        'Supply voltage': 'جهد المصدر',
        'Resistance': 'المقاومة',
        'Capacitance': 'السعة',
        'Double the resistance and check that charging takes twice as long.': 'ضاعف المقاومة وتحقّق من أن الشحن يستغرق ضعف الزمن.',
        'Read the voltage at one time constant and compare it with 63% of the supply voltage.': `اقرأ الجهد عند ثابت زمني واحد وقارنه بنسبة ${L('63%')} من جهد المصدر.`,
        // Titration: controls, readouts and graphs
        'Acid in Flask': 'الحمض في الدورق',
        'Hydrochloric acid (HCl) – strong': `حمض الهيدروكلوريك ${L('(HCl)')} – قوي`,
        'Ethanoic acid (CH₃COOH) – weak': `حمض الإيثانويك ${L('(CH₃COOH)')} – ضعيف`,
        'Indicator': 'الكاشف',
        'Phenolphthalein': 'الفينولفثالين',
        'Methyl Orange': 'الميثيل البرتقالي',
        'Bromothymol Blue': 'أزرق البروموثيمول',
        'Acid Concentration': 'تركيز الحمض',
        'Acid Volume': 'حجم الحمض',
        'NaOH Concentration': `تركيز ${L('NaOH')}`,
        'Drip Rate': 'معدل التنقيط',
        'Unknown acid concentration': 'تركيز الحمض مجهول',
        'Auto-stop at colour change': 'إيقاف تلقائي عند تغيّر اللون',
        'Show theoretical curve': 'إظهار المنحنى النظري',
        'Open Tap': 'فتح الصنبور',
        'Close Tap': 'إغلاق الصنبور',
        'Add 1 Drop': 'إضافة قطرة واحدة',
        'Add 1 mL': `إضافة ${L('1 mL')}`,
        'Refill Burette': 'إعادة ملء السحاحة',
        'Titration Data': 'بيانات المعايرة',
        'NaOH added': `${L('NaOH')} المضاف`,
        'Burette reading': 'قراءة السحاحة',
        'Indicator colour': 'لون الكاشف',
        'End point (colour change)': 'نقطة النهاية (تغيّر اللون)',
        'Moles & Concentration': 'المولات والتركيز',
        'Equivalence volume': 'حجم التكافؤ',
        'Moles of acid': 'مولات الحمض',
        'Moles of OH⁻ added': `مولات ${L('OH⁻')} المضافة`,
        'Acid concentration from reading': 'تركيز الحمض من القراءة',
        'Stage': 'المرحلة',
        'Before equivalence': 'قبل نقطة التكافؤ',
        'Buffer region': 'منطقة المحلول المنظِّم',
        'Half-equivalence (pH = pKₐ)': `نصف التكافؤ ${L('(pH = pKₐ)')}`,
        'At equivalence': 'عند نقطة التكافؤ',
        'After equivalence': 'بعد نقطة التكافؤ',
        'Hidden': 'مخفي',
        'Not yet': 'لم تُبلغ بعد',
        'Colourless': 'عديم اللون',
        'Pale pink': 'وردي فاتح',
        'Pink': 'وردي',
        'Red': 'أحمر',
        'Orange': 'برتقالي',
        'Yellow': 'أصفر',
        'Green': 'أخضر',
        'Blue': 'أزرق',
        'Titration Curve': 'منحنى المعايرة',
        'Slope': 'الميل',
        'Titration Tips': 'نصائح المعايرة',
        'Open the tap quickly at first, then add the base drop by drop near the end point.':
            'افتح الصنبور بسرعة في البداية، ثم أضف القاعدة قطرة قطرة بالقرب من نقطة النهاية.',
        'Read the burette at the bottom of the meniscus, to two decimal places.':
            'اقرأ السحاحة عند أسفل الهلالة، لأقرب منزلتين عشريتين.',
        'Choose an indicator that changes colour on the steep part of the curve.':
            'اختر كاشفًا يتغيّر لونه على الجزء شديد الانحدار من المنحنى.',
        // Theory: titration
        'Predict the volume of NaOH needed to reach the end point.': `توقّع حجم ${L('NaOH')} اللازم للوصول إلى نقطة النهاية.`,
        'In a titration, a base of known concentration is added from a burette to a measured volume of acid until the moles of OH⁻ added equal the moles of H₃O⁺ in the flask. This is the equivalence point.':
            `في المعايرة تُضاف قاعدة معلومة التركيز من السحاحة إلى حجم مقيس من الحمض حتى تتساوى مولات ${L('OH⁻')} المضافة مع مولات ${L('H₃O⁺')} في الدورق، وهذه هي نقطة التكافؤ.`,
        'An indicator changes colour over a narrow pH range. A suitable indicator changes colour on the steep part of the titration curve, so the end point matches the equivalence point. A weak acid gives an equivalence point above pH 7, so phenolphthalein suits it best.':
            `يتغيّر لون الكاشف ضمن مدى ضيّق من ${L('pH')}. والكاشف المناسب يتغيّر لونه على الجزء شديد الانحدار من منحنى المعايرة، فتطابق نقطة النهاية نقطة التكافؤ. ويعطي الحمض الضعيف نقطة تكافؤ أعلى من ${L('pH 7')}، لذا يناسبه الفينولفثالين أكثر من غيره.`,
        'Acid concentration': 'تركيز الحمض',
        'Volume of acid': 'حجم الحمض',
        'Base concentration': 'تركيز القاعدة',
        'Volume of base added': 'حجم القاعدة المضافة',
        'Titrate 25 mL of 0.10 M HCl with 0.10 M NaOH and check that the end point is at 25 mL.':
            `عايِر ${L('25 mL')} من ${L('0.10 M HCl')} بمحلول ${L('0.10 M NaOH')} وتحقّق من أن نقطة النهاية عند ${L('25 mL')}.`,
        'Titrate ethanoic acid with methyl orange and explain why the colour changes too early.':
            'عايِر حمض الإيثانويك باستخدام الميثيل البرتقالي وفسّر لماذا يتغيّر اللون مبكرًا.',
        'Turn on the unknown acid, find the end point and calculate the acid concentration.':
            'فعّل الحمض المجهول، وحدّد نقطة النهاية، ثم احسب تركيز الحمض.',
        // Ballistic pendulum: controls, readouts and graphs
        'Bullet Mass': 'كتلة الرصاصة',
        'Block Mass': 'كتلة القطعة الخشبية',
        'Bullet Speed': 'سرعة الرصاصة',
        'String Length': 'طول الخيط',
        'Mars': 'المريخ',
        'Mystery bullet speed': 'سرعة رصاصة مجهولة',
        'Slow motion': 'حركة بطيئة',
        'Your calculated bullet speed': 'سرعة الرصاصة التي حسبتها',
        'Check': 'تحقّق',
        'Fire': 'إطلاق',
        'Swing Angle': 'زاوية التأرجح',
        'Block Height': 'ارتفاع القطعة',
        'The Collision': 'التصادم',
        'The Swing': 'التأرجح',
        'Momentum before': 'كمية الحركة قبل التصادم',
        'Momentum after': 'كمية الحركة بعد التصادم',
        'Kinetic energy before': 'الطاقة الحركية قبل التصادم',
        'Kinetic energy after': 'الطاقة الحركية بعد التصادم',
        'Energy lost as heat': 'الطاقة المتحوّلة إلى حرارة',
        'Speed after collision': 'السرعة بعد التصادم',
        'Rise of the block': 'ارتفاع صعود القطعة',
        'Maximum angle': 'أقصى زاوية',
        'Bullet speed from h': `سرعة الرصاصة من ${L('h')}`,
        'Ready to fire': 'جاهز للإطلاق',
        'Bullet in flight': 'الرصاصة في الهواء',
        'Swinging up': 'تتأرجح إلى الأعلى',
        'Highest point reached': 'تم الوصول إلى أعلى نقطة',
        'Hit the safety stop': 'اصطدمت بالمصدّ',
        'How it works': 'كيف تعمل التجربة',
        'In the collision, momentum is conserved.': 'في التصادم تُحفظ كمية الحركة.',
        'In the swing, mechanical energy is conserved.': 'في التأرجح تُحفظ الطاقة الميكانيكية.',
        'Measure h, find V, then find the bullet speed v.': `قِس ${L('h')}، ثم أوجد ${L('V')}، ثم أوجد سرعة الرصاصة ${L('v')}.`,
        // Theory: ballistic pendulum
        'Predict how high the block will rise.': 'توقّع الارتفاع الذي ستصعد إليه القطعة الخشبية.',
        'The bullet sticks in the block, so the collision is perfectly inelastic. Momentum is conserved during the very short collision, but most of the kinetic energy turns into heat and sound.':
            'تنغرس الرصاصة في القطعة الخشبية، لذا يكون التصادم عديم المرونة تمامًا. تُحفظ كمية الحركة خلال زمن التصادم القصير جدًا، لكن معظم الطاقة الحركية يتحوّل إلى حرارة وصوت.',
        'After the collision the block swings up. Now mechanical energy is conserved: the kinetic energy of the block and bullet becomes gravitational potential energy at the highest point. Measuring the height h gives the speed V, and momentum then gives the bullet speed v.':
            `بعد التصادم تتأرجح القطعة إلى الأعلى، وهنا تُحفظ الطاقة الميكانيكية: تتحوّل الطاقة الحركية للقطعة والرصاصة إلى طاقة وضع جاذبية عند أعلى نقطة. قياس الارتفاع ${L('h')} يعطي السرعة ${L('V')}، ثم تعطي كمية الحركة سرعة الرصاصة ${L('v')}.`,
        'Bullet mass': 'كتلة الرصاصة',
        'Block mass': 'كتلة القطعة الخشبية',
        'Bullet speed': 'سرعة الرصاصة',
        'Speed just after the collision': 'السرعة بعد التصادم مباشرة',
        'Double the bullet speed and check that the height becomes four times larger.': 'ضاعف سرعة الرصاصة وتحقّق من أن الارتفاع يصبح أربعة أضعاف.',
        'Compare the kinetic energy before and after the collision. Where did the energy go?': 'قارن الطاقة الحركية قبل التصادم وبعده. أين ذهبت الطاقة؟',
        'Turn on the mystery bullet, measure h and calculate the bullet speed.': `فعّل الرصاصة المجهولة، وقِس ${L('h')}، ثم احسب سرعة الرصاصة.`,
        // Static electricity: controls, readouts and graphs
        'Experiment Part': 'جزء التجربة',
        'Charging by Friction': 'الشحن بالدلك',
        'The Electroscope': 'الكشّاف الكهربائي',
        "Coulomb's Law": 'قانون كولوم',
        'Rod and Cloth': 'الساق والقماش',
        'Plastic rod + wool cloth': 'ساق بلاستيكية + قطعة صوف',
        'Glass rod + silk cloth': 'ساق زجاجية + قطعة حرير',
        'Drag the rod across the cloth to rub it, then hold it over the paper pieces.': 'اسحب الساق على القماش لدلكها، ثم قرّبها فوق قصاصات الورق.',
        'Rub 5 Times': 'افرك 5 مرات',
        'Charging by friction': 'الشحن بالدلك',
        'Only electrons move. The object that gains electrons becomes negative.': 'تنتقل الإلكترونات فقط، والجسم الذي يكتسب إلكترونات يصبح سالب الشحنة.',
        'The other object loses the same number, so it becomes equally positive.': 'ويفقد الجسم الآخر العدد نفسه، فيصبح موجب الشحنة بالمقدار نفسه.',
        'Charged Rod': 'الساق المشحونة',
        'Negative rod (−20 nC)': `ساق سالبة ${L('(−20 nC)')}`,
        'Positive rod (+20 nC)': `ساق موجبة ${L('(+20 nC)')}`,
        'Electroscope Material': 'مادة الكشّاف',
        'Metal (conductor)': 'فلز (موصل)',
        'Plastic (insulator)': 'بلاستيك (عازل)',
        'Rod Distance': 'بُعد الساق',
        'Touch the Knob': 'المس القرص',
        'Ground: OFF': 'التأريض: متوقف',
        'Ground: ON': 'التأريض: يعمل',
        'Recharge Rod': 'إعادة شحن الساق',
        'Charging the electroscope': 'شحن الكشّاف الكهربائي',
        'Conduction: touch the knob with the rod. The electroscope gets the same sign as the rod.': 'التوصيل: المس القرص بالساق، فيكتسب الكشّاف شحنة بنفس إشارة الساق.',
        'Induction: bring the rod near, ground the knob, remove the ground, then move the rod away. The electroscope gets the opposite sign.': 'الحث: قرّب الساق، ثم أرِّض القرص، ثم أزل التأريض، ثم أبعد الساق، فيكتسب الكشّاف شحنة بإشارة معاكسة.',
        'Charge q₁': `الشحنة ${L('q₁')}`,
        'Charge q₂': `الشحنة ${L('q₂')}`,
        'Mass of Hanging Sphere': 'كتلة الكرة المعلّقة',
        'Stand Distance': 'بُعد الحامل',
        'Unknown charge q₂': `شحنة ${L('q₂')} مجهولة`,
        'Show field lines': 'إظهار خطوط المجال',
        'Your calculated q₂': `قيمة ${L('q₂')} التي حسبتها`,
        'Measuring the force': 'قياس القوة',
        "The thread angle φ gives the electric force. Then Coulomb's law gives the charge.": `زاوية الخيط ${L('φ')} تعطي القوة الكهربائية، ثم يعطي قانون كولوم الشحنة.`,
        'Charge on Each Object': 'الشحنة على كل جسم',
        'Rod Charge While Rubbing': 'شحنة الساق أثناء الدلك',
        'Charge Distribution': 'توزيع الشحنة',
        'Leaf Angle': 'زاوية الورقتين',
        'Force vs Distance': 'القوة مقابل المسافة',
        'Force vs 1/r²': `القوة مقابل ${L('1/r²')}`,
        'Rod charge': 'شحنة الساق',
        'Cloth charge': 'شحنة القماش',
        'Total charge': 'الشحنة الكلية',
        'Electrons moved': 'الإلكترونات المنقولة',
        'Neutral': 'متعادل',
        'Charged by friction': 'مشحون بالدلك',
        'Maximum charge reached': 'وصلت الشحنة إلى أقصى قيمة',
        'Knob charge': 'شحنة القرص',
        'Leaves charge': 'شحنة الورقتين',
        'Net charge': 'الشحنة الكلية',
        'Leaf angle': 'زاوية الورقتين',
        'Charges separated by induction': 'انفصلت الشحنات بالحث',
        'Charged by conduction (same sign as the rod)': 'مشحون بالتوصيل (بنفس إشارة الساق)',
        'Charged by induction (opposite sign to the rod)': 'مشحون بالحث (بإشارة معاكسة للساق)',
        'Insulator: charges cannot move': 'عازل: لا تتحرك الشحنات',
        'Insulator: charge stays where it touched': 'عازل: تبقى الشحنة مكان التلامس',
        'Charged': 'مشحون',
        'Grounded: electrons flow to or from the Earth': 'مؤرَّض: تتدفق الإلكترونات من الأرض أو إليها',
        'Distance between centres': 'المسافة بين المركزين',
        'Thread angle': 'زاوية الخيط',
        'Electric force': 'القوة الكهربائية',
        'Weight': 'الوزن',
        'Force type': 'نوع القوة',
        'No force (a sphere is neutral)': 'لا توجد قوة (إحدى الكرتين متعادلة)',
        'Repulsion (like charges)': 'تنافر (شحنات متشابهة)',
        'Attraction (unlike charges)': 'تجاذب (شحنات مختلفة)',
        // Theory: static electricity
        'Write your prediction before you test it.': 'اكتب توقّعك قبل أن تختبره.',
        'Objects become charged when electrons move from one object to another. Rubbing a plastic rod with wool moves electrons onto the rod, so the rod becomes negative and the wool becomes equally positive. Charge is never created or destroyed.':
            'تُشحن الأجسام عندما تنتقل الإلكترونات من جسم إلى آخر. دلك ساق بلاستيكية بالصوف ينقل الإلكترونات إلى الساق، فتصبح الساق سالبة ويصبح الصوف موجبًا بالمقدار نفسه. فالشحنة لا تفنى ولا تُستحدث.',
        'In a conductor electrons move freely, so a nearby charged rod can separate the charges (induction), and touching passes charge on (conduction). Grounding lets electrons flow to or from the Earth. In an insulator the charges cannot move.':
            'في الموصل تتحرك الإلكترونات بحرية، لذلك تستطيع ساق مشحونة قريبة أن تفصل الشحنات (الحث)، وينقل التلامس الشحنة (التوصيل). ويسمح التأريض بتدفق الإلكترونات من الأرض أو إليها. أما في العازل فلا تتحرك الشحنات.',
        'Two charged spheres push apart if their charges have the same sign and pull together if the signs are opposite. The force follows Coulomb’s law: doubling the distance makes the force four times smaller.':
            'تتنافر الكرتان المشحونتان إذا كانت شحنتاهما متشابهتين، وتتجاذبان إذا كانتا مختلفتين. وتتبع القوة قانون كولوم: مضاعفة المسافة تجعل القوة أصغر بأربع مرات.',
        'Charges of the two spheres': 'شحنتا الكرتين',
        'Distance between the centres': 'المسافة بين المركزين',
        'Coulomb constant': 'ثابت كولوم',
        'Mass of the hanging sphere': 'كتلة الكرة المعلّقة',
        'Angle of the thread': 'زاوية الخيط',
        'Rub the plastic rod, then the glass rod, and compare the sign of the charge on the rod and on the cloth.': 'ادلك الساق البلاستيكية ثم الزجاجية، وقارن إشارة الشحنة على الساق وعلى القماش.',
        'Charge the electroscope by induction: bring the rod near, ground it, remove the ground, then move the rod away.': 'اشحن الكشّاف بالحث: قرّب الساق، ثم أرِّضه، ثم أزل التأريض، ثم أبعد الساق.',
        'Double the distance between the spheres and check that the force becomes four times smaller.': 'ضاعف المسافة بين الكرتين وتحقّق من أن القوة تصبح أصغر بأربع مرات.',
        // Work, energy and power
        'Pull with a Rope': 'السحب بحبل',
        'Spring Launcher': 'قاذف النابض',
        'Pulling Force': 'قوة السحب',
        'Rope Angle': 'زاوية الحبل',
        'Pulling Distance': 'مسافة السحب',
        'Spring Constant': 'ثابت النابض',
        'Compression': 'مقدار الانضغاط',
        'Crate Mass': 'كتلة الصندوق',
        'Floor': 'الأرضية',
        'Ice': 'جليد',
        'Wooden floor': 'أرضية خشبية',
        'Concrete': 'خرسانة',
        'Carpet': 'سجّاد',
        'Show force arrows': 'إظهار أسهم القوى',
        'Your predicted speed at the end of the pull': 'السرعة التي تتوقعها عند نهاية السحب',
        'Your predicted speed when the crate leaves the spring': 'السرعة التي تتوقعها عندما يغادر الصندوق النابض',
        'Power vs Time': 'القدرة مقابل الزمن',
        'Work Done': 'الشغل المبذول',
        'Work by the force': 'شغل القوة',
        'Work by friction': 'شغل الاحتكاك',
        'Work by weight and normal force': 'شغل الوزن والقوة العمودية',
        'Net work': 'الشغل الكلي',
        'Energy and Power': 'الطاقة والقدرة',
        'Speed': 'السرعة',
        'Power now': 'القدرة الآن',
        'Kinetic energy': 'الطاقة الحركية',
        'Average power': 'متوسط القدرة',
        'Ready': 'جاهز',
        'Paused': 'متوقف مؤقتًا',
        'Pulling': 'جارٍ السحب',
        'Pushed by the spring': 'يدفعه النابض',
        'Sliding to a stop': 'ينزلق حتى يتوقف',
        'Stopped': 'توقف',
        'Static friction holds the crate': 'الاحتكاك السكوني يمسك الصندوق',
        'Work–energy theorem': 'مبرهنة الشغل والطاقة',
        'Only the part of a force along the motion does work. Friction does negative work.': 'لا يبذل شغلًا إلا مركّبة القوة في اتجاه الحركة، ويبذل الاحتكاك شغلًا سالبًا.',
        'The area under the force–distance graph is the work done.': 'المساحة تحت منحنى القوة-الإزاحة تساوي الشغل المبذول.',
        // Theory: work, energy and power
        'Predict the speed of the crate at the end of the push or pull.': 'توقّع سرعة الصندوق عند نهاية الدفع أو السحب.',
        'Work is done when a force moves an object. Only the part of the force along the motion, F cosθ, does work. Forces at 90° to the motion, such as the weight and the normal force, do no work.':
            `يُبذل شغل عندما تحرّك قوةٌ جسمًا، ولا يبذل الشغل إلا مركّبة القوة في اتجاه الحركة ${L('F cosθ')}. أما القوى العمودية على الحركة، مثل الوزن والقوة العمودية، فلا تبذل شغلًا.`,
        'Friction acts against the motion, so it does negative work. The net work done by all the forces equals the change in kinetic energy (the work–energy theorem). The work done by a changing force is the area under the force–distance graph, so a spring does ½kx².':
            `يعاكس الاحتكاك الحركة فيبذل شغلًا سالبًا. والشغل الكلي الذي تبذله جميع القوى يساوي التغيّر في الطاقة الحركية (مبرهنة الشغل والطاقة). وشغل القوة المتغيّرة هو المساحة تحت منحنى القوة-الإزاحة، لذا يبذل النابض شغلًا مقداره ${L('½kx²')}.`,
        'Power is the rate of doing work: P = W/t, or P = F v for a force moving at speed v.':
            `القدرة هي معدل بذل الشغل: ${L('P = W/t')}، أو ${L('P = F v')} لقوة تتحرك بسرعة ${L('v')}.`,
        'Pulling force': 'قوة السحب',
        'Angle of the rope': 'زاوية الحبل',
        'Distance moved': 'المسافة المقطوعة',
        'Coefficient of kinetic friction': 'معامل الاحتكاك الحركي',
        'Spring constant': 'ثابت النابض',
        'Spring compression': 'انضغاط النابض',
        'Pull at 0° and then at 60° with the same force. Which does more work, and why?': `اسحب بزاوية ${L('0°')} ثم بزاوية ${L('60°')} بالقوة نفسها. أيهما يبذل شغلًا أكبر، ولماذا؟`,
        'Check that the net work always equals ½mv² of the crate.': `تحقّق من أن الشغل الكلي يساوي دائمًا ${L('½mv²')} للصندوق.`,
        'Double the spring compression and check that the spring does four times the work.': 'ضاعف انضغاط النابض وتحقّق من أن شغل النابض يصبح أربعة أضعاف.',
        // Energy roller coaster
        'Drag the round handles on the hill tops to reshape the track.': 'اسحب المقابض الدائرية على قمم التلال لتغيير شكل المسار.',
        'Starting Height': 'ارتفاع البداية',
        'Hill 1 Height': `ارتفاع التل ${L('1')}`,
        'Hill 2 Height': `ارتفاع التل ${L('2')}`,
        'Hill 3 Height': `ارتفاع التل ${L('3')}`,
        'Car Mass': 'كتلة العربة',
        'Friction Coefficient': 'معامل الاحتكاك',
        'Show velocity arrow': 'إظهار سهم السرعة',
        'Your predicted speed at the top of Hill 1': `السرعة التي تتوقعها عند قمة التل ${L('1')}`,
        'Potential Energy Curve': 'منحنى طاقة الوضع',
        'Energy vs Time': 'الطاقة مقابل الزمن',
        'Potential energy': 'طاقة الوضع',
        'Heat from friction': 'الحرارة الناتجة عن الاحتكاك',
        'Mechanical energy': 'الطاقة الميكانيكية',
        'Total energy': 'الطاقة الكلية',
        'Motion': 'الحركة',
        'Height': 'الارتفاع',
        'g-force felt by riders': `قوة ${L('g')} التي يشعر بها الركاب`,
        'Speed at the top of Hill 1': `السرعة عند قمة التل ${L('1')}`,
        'Never reached': 'لم تصل إليها',
        'Rolling': 'تتحرك',
        'Rolling back and forth': 'تتحرك ذهابًا وإيابًا',
        'Rolling back and forth, losing energy': 'تتحرك ذهابًا وإيابًا وتفقد طاقة',
        'Stopped by friction': 'أوقفها الاحتكاك',
        'Conservation of energy': 'حفظ الطاقة',
        'Without friction the mechanical energy stays constant, so v = √(2g(h₀ − h)). The mass cancels!': `بدون احتكاك تبقى الطاقة الميكانيكية ثابتة، لذا ${L('v = √(2g(h₀ − h))')}. والكتلة تُختصر!`,
        'With friction, some mechanical energy becomes heat, but the total stays the same.': 'مع الاحتكاك يتحوّل جزء من الطاقة الميكانيكية إلى حرارة، لكن الطاقة الكلية تبقى ثابتة.',
        // Theory: roller coaster
        'Predict the speed of the car at the top of Hill 1.': `توقّع سرعة العربة عند قمة التل ${L('1')}.`,
        'Gravity is a conservative force: the work it does depends only on the change in height, not on the path. Without friction the mechanical energy KE + PE stays constant, so the car is fastest at the lowest points and slowest at the highest points.':
            'الجاذبية قوة محافظة: شغلها يعتمد على التغيّر في الارتفاع فقط لا على المسار. وبدون احتكاك تبقى الطاقة الميكانيكية (الحركية + الوضع) ثابتة، فتكون العربة أسرع ما يمكن في أخفض النقاط وأبطأ ما يمكن في أعلاها.',
        'Friction is a non-conservative force. It does negative work and turns mechanical energy into heat, so each hill the car can reach is lower than the last. The total energy, including the heat, is still conserved.':
            'الاحتكاك قوة غير محافظة؛ يبذل شغلًا سالبًا ويحوّل الطاقة الميكانيكية إلى حرارة، فيصبح كل تل تبلغه العربة أخفض من سابقه. ومع ذلك تبقى الطاقة الكلية، بما فيها الحرارة، محفوظة.',
        'On the potential-energy curve U(x) the car can only be where U is below its mechanical energy. Where the energy line meets the curve the car stops and turns back: these are the turning points.':
            `على منحنى طاقة الوضع ${L('U(x)')} لا تستطيع العربة أن توجد إلا حيث تكون ${L('U')} أقل من طاقتها الميكانيكية. وحيث يلتقي خط الطاقة بالمنحنى تتوقف العربة وترجع: هذه هي نقاط الانعكاس.`,
        'Starting height': 'ارتفاع البداية',
        'Height of the car': 'ارتفاع العربة',
        'Speed of the car': 'سرعة العربة',
        'Mass of the car': 'كتلة العربة',
        'Friction coefficient': 'معامل الاحتكاك',
        'Potential energy, mgh': `طاقة الوضع، ${L('mgh')}`,
        'Make Hill 2 higher than the starting height and predict whether the car gets over it.': `اجعل التل ${L('2')} أعلى من ارتفاع البداية وتوقّع هل ستتجاوزه العربة.`,
        'Change the mass and check that the speed at each point stays the same.': 'غيّر الكتلة وتحقّق من أن السرعة عند كل نقطة تبقى كما هي.',
        'Turn on friction and measure how much energy becomes heat before the car stops.': 'شغّل الاحتكاك وقِس مقدار الطاقة التي تتحوّل إلى حرارة قبل أن تتوقف العربة.',
        // Photoelectric effect, electromagnetic induction, refraction
        'Modern Physics': 'الفيزياء الحديثة',
        'Photoelectric Effect': 'التأثير الكهروضوئي',
        'Photoelectric Effect Simulator': 'محاكي التأثير الكهروضوئي',
        'Electromagnetic Induction': 'الحث الكهرومغناطيسي',
        'Electromagnetic Induction Simulator': 'محاكي الحث الكهرومغناطيسي',
        'Refraction & Total Internal Reflection': 'الانكسار والانعكاس الكلي الداخلي',
        'Refraction Simulator': 'محاكي الانكسار',
        'Preparing photoelectric effect experiment…': 'جارٍ تحضير تجربة التأثير الكهروضوئي…',
        'Preparing electromagnetic induction experiment…': 'جارٍ تحضير تجربة الحث الكهرومغناطيسي…',
        'Preparing refraction experiment…': 'جارٍ تحضير تجربة الانكسار…',
        'Current vs Voltage': 'التيار مقابل الجهد',
        'Max Kinetic Energy vs Frequency': 'أقصى طاقة حركية مقابل التردد',
        'Intensity': 'الشدة',
        'Metal': 'الفلز',
        'Sodium': 'الصوديوم',
        'Potassium': 'البوتاسيوم',
        'Calcium': 'الكالسيوم',
        'Zinc': 'الخارصين',
        'Copper': 'النحاس',
        'Platinum': 'البلاتين',
        'Unknown metal': 'فلز مجهول',
        'Show photons': 'إظهار الفوتونات',
        'Your calculated work function': 'دالة الشغل التي حسبتها',
        'Find V₀': `أوجد ${L('V₀')}`,
        'The Light': 'الضوء',
        'Photon energy': 'طاقة الفوتون',
        'Threshold wavelength': 'الطول الموجي الحرج',
        'The Electrons': 'الإلكترونات',
        'Work function': 'دالة الشغل',
        'Maximum kinetic energy': 'أقصى طاقة حركية',
        'Stopping voltage': 'جهد الإيقاف',
        'The lamp is off': 'المصباح مطفأ',
        'No electrons: photon energy is below the work function': 'لا إلكترونات: طاقة الفوتون أقل من دالة الشغل',
        'The reverse voltage stops every electron': 'الجهد العكسي يوقف كل الإلكترونات',
        'Saturation: every freed electron is collected': 'إشباع: تُجمع كل الإلكترونات المتحررة',
        'The reverse voltage stops the slower electrons': 'الجهد العكسي يوقف الإلكترونات الأبطأ',
        "Einstein's photoelectric equation": 'معادلة أينشتاين الكهروضوئية',
        'The colour (frequency) decides whether electrons escape and how fast. The brightness only decides how many.': 'اللون (التردد) يحدد هل تتحرر الإلكترونات وبأي سرعة، أما السطوع فيحدد عددها فقط.',
        'Make the voltage negative until the current just reaches zero: that is −V₀.': `اجعل الجهد سالبًا حتى ينعدم التيار تمامًا: هذا هو ${L('−V₀')}.`,
        'Predict the stopping voltage before you measure it.': 'توقّع جهد الإيقاف قبل أن تقيسه.',
        'Light arrives in packets of energy called photons, each with E = hf. One photon gives all its energy to one electron. If hf is smaller than the work function φ of the metal, no electrons escape, however bright the light is.': `يصل الضوء على شكل حزم من الطاقة تسمى الفوتونات، طاقة كل منها ${L('E = hf')}. يعطي الفوتون الواحد طاقته كلها لإلكترون واحد، فإذا كانت ${L('hf')} أصغر من دالة الشغل ${L('φ')} للفلز لا يتحرر أي إلكترون مهما كان الضوء ساطعًا.`,
        'Above the threshold frequency, electrons escape with kinetic energy up to KEmax = hf − φ. A reverse voltage V₀ that stops even the fastest electrons measures this energy: eV₀ = KEmax. Brighter light gives more electrons and more current, but not faster ones.': `فوق التردد الحرج تتحرر الإلكترونات بطاقة حركية تصل إلى ${L('KEmax = hf − φ')}. والجهد العكسي ${L('V₀')} الذي يوقف حتى أسرع الإلكترونات يقيس هذه الطاقة: ${L('eV₀ = KEmax')}. والضوء الأسطع يعطي إلكترونات أكثر وتيارًا أكبر، لكن ليس إلكترونات أسرع.`,
        'Wavelength of the light': 'الطول الموجي للضوء',
        'Frequency, f = c / λ': `التردد، ${L('f = c / λ')}`,
        'Work function of the metal': 'دالة الشغل للفلز',
        'Planck constant, 6.63 × 10⁻³⁴ J·s': `ثابت بلانك، ${L('6.63 × 10⁻³⁴ J·s')}`,
        'Use red light on sodium at full brightness. Do any electrons escape?': 'سلّط ضوءًا أحمر على الصوديوم بأقصى سطوع. هل تتحرر أي إلكترونات؟',
        'Double the intensity and check that the stopping voltage does not change.': 'ضاعف الشدة وتحقّق من أن جهد الإيقاف لا يتغيّر.',
        'Measure V₀ at three wavelengths and plot KEmax against f. The slope is h.': `قِس ${L('V₀')} عند ثلاثة أطوال موجية وارسم ${L('KEmax')} مقابل ${L('f')}. الميل يساوي ${L('h')}.`,
        'Magnetic Flux': 'التدفق المغناطيسي',
        'Induced EMF': 'القوة الدافعة الكهربائية المستحثة',
        'Drag the magnet through the coil, or switch to automatic motion.': 'اسحب المغناطيس عبر الملف، أو انتقل إلى الحركة التلقائية.',
        'Drag the magnet yourself': 'اسحب المغناطيس بنفسك',
        'Automatic: in and out of the coil': 'تلقائي: دخولًا وخروجًا من الملف',
        'Speed of the Motion': 'سرعة الحركة',
        'Number of Turns': 'عدد اللفات',
        'Magnet Strength': 'شدة المغناطيس',
        'Show current direction': 'إظهار اتجاه التيار',
        'Flip Magnet': 'اقلب المغناطيس',
        'Flux and EMF': 'التدفق والقوة الدافعة',
        'Flux linkage': 'التدفق الكلي',
        'Rate of change of flux': 'معدل تغيّر التدفق',
        "Lenz's Law": 'قانون لنز',
        'Magnet speed': 'سرعة المغناطيس',
        'Left end of the coil': 'الطرف الأيسر للملف',
        'North pole': 'قطب شمالي',
        'South pole': 'قطب جنوبي',
        'No pole': 'لا قطب',
        'Magnet at rest: no change in flux, no current': 'المغناطيس ساكن: لا تغيّر في التدفق ولا تيار',
        'Flux not changing here: no current': 'التدفق لا يتغيّر هنا: لا تيار',
        'Flux increasing: the coil pushes back': 'التدفق يزداد: الملف يدفع المغناطيس',
        'Flux decreasing: the coil pulls back': 'التدفق يتناقص: الملف يجذب المغناطيس',
        "Faraday's and Lenz's laws": 'قانونا فاراداي ولنز',
        'A current flows only while the flux is changing. Faster motion, a stronger magnet or more turns give a bigger EMF.': 'يمر التيار فقط أثناء تغيّر التدفق. الحركة الأسرع أو المغناطيس الأقوى أو اللفات الأكثر تعطي قوة دافعة أكبر.',
        "The minus sign is Lenz's law: the coil becomes a magnet that opposes the motion.": 'إشارة السالب هي قانون لنز: يصبح الملف مغناطيسًا يعاكس الحركة.',
        'Predict which way the needle moves when the magnet is pulled out.': 'توقّع اتجاه انحراف المؤشر عند سحب المغناطيس إلى الخارج.',
        'A current is induced in a coil whenever the magnetic flux through it changes. The faster the flux changes, and the more turns the coil has, the bigger the induced EMF (Faraday’s law). A magnet that is not moving induces nothing.': 'يُستحث تيار في الملف كلما تغيّر التدفق المغناطيسي خلاله. وكلما تغيّر التدفق أسرع وزاد عدد لفات الملف، كبرت القوة الدافعة المستحثة (قانون فاراداي). والمغناطيس الساكن لا يستحث شيئًا.',
        'The induced current always flows in the direction that opposes the change that caused it (Lenz’s law). When a north pole approaches, the near end of the coil becomes a north pole and pushes it back; when it is pulled away, that end becomes a south pole and pulls it back.': 'يسري التيار المستحث دائمًا في الاتجاه الذي يعاكس التغيّر المسبب له (قانون لنز). فعندما يقترب قطب شمالي يصبح طرف الملف القريب قطبًا شماليًا فيدفعه، وعندما يُسحب بعيدًا يصبح ذلك الطرف قطبًا جنوبيًا فيجذبه.',
        'Number of turns': 'عدد اللفات',
        'Magnetic flux through one turn': 'التدفق المغناطيسي عبر لفة واحدة',
        'Strength of the magnet': 'شدة المغناطيس',
        'Speed of the magnet': 'سرعة المغناطيس',
        'Push the magnet in slowly and then quickly. Compare the peak EMF.': 'أدخل المغناطيس ببطء ثم بسرعة، وقارن أعلى قيمة للقوة الدافعة.',
        'Hold the magnet still inside the coil. Why is there no current?': 'أبقِ المغناطيس ساكنًا داخل الملف. لماذا لا يوجد تيار؟',
        'Flip the magnet and check that the current reverses.': 'اقلب المغناطيس وتحقّق من انعكاس اتجاه التيار.',
        'Angle of Refraction': 'زاوية الانكسار',
        'Light Reflected': 'الضوء المنعكس',
        'Drag the laser around the circle to change the angle.': 'اسحب الليزر حول الدائرة لتغيير الزاوية.',
        'Angle of Incidence': 'زاوية السقوط',
        'Top Material': 'المادة العلوية',
        'Bottom Material': 'المادة السفلية',
        'Laser Colour': 'لون الليزر',
        'Air': 'الهواء',
        'Water': 'الماء',
        'Glass': 'الزجاج',
        'Diamond': 'الألماس',
        'Unknown bottom material': 'مادة سفلية مجهولة',
        'Show wavefronts': 'إظهار مقدمات الموجات',
        'Your calculated refractive index': 'معامل الانكسار الذي حسبته',
        'Swap Materials': 'تبديل المادتين',
        'Angles': 'الزوايا',
        'Angle of incidence': 'زاوية السقوط',
        'Angle of refraction': 'زاوية الانكسار',
        'Critical angle': 'الزاوية الحرجة',
        'The Light in Each Material': 'الضوء في كل مادة',
        'Speed in the top material': 'السرعة في المادة العلوية',
        'Speed in the bottom material': 'السرعة في المادة السفلية',
        'Wavelength in the bottom material': 'الطول الموجي في المادة السفلية',
        'Light reflected': 'الضوء المنعكس',
        'No refracted ray': 'لا يوجد شعاع منكسر',
        'None (n₁ ≤ n₂)': `لا توجد ${L('(n₁ ≤ n₂)')}`,
        'Total internal reflection': 'انعكاس كلي داخلي',
        'Along the normal: no bending': 'على امتداد العمود المقام: لا انكسار',
        'Same material: no bending': 'المادة نفسها: لا انكسار',
        'Slows down and bends towards the normal': 'يتباطأ وينكسر مقتربًا من العمود المقام',
        'Speeds up and bends away from the normal': 'يتسارع وينكسر مبتعدًا عن العمود المقام',
        "Snell's law": 'قانون سنل',
        'Angles are measured from the normal (the dashed line), not from the surface.': 'تُقاس الزوايا من العمود المقام (الخط المتقطع) وليس من السطح.',
        'From a denser to a less dense material, above the critical angle all the light is reflected.': 'من مادة أكثر كثافة ضوئية إلى أقل كثافة، وفوق الزاوية الحرجة، ينعكس كل الضوء.',
        'Predict the angle of refraction before you aim the laser.': 'توقّع زاوية الانكسار قبل أن توجّه الليزر.',
        'Light changes speed when it enters a new material, so it bends at the boundary. Entering a denser material (higher n) it slows down, its wavelength gets shorter, and it bends towards the normal. The frequency does not change.': `يتغيّر مقدار سرعة الضوء عند دخوله مادة جديدة، فينكسر عند الحد الفاصل. وعند دخوله مادة أكثر كثافة ضوئية (${L('n')} أكبر) يتباطأ ويقصر طوله الموجي وينكسر مقتربًا من العمود المقام، بينما لا يتغيّر تردده.`,
        'Going from a denser to a less dense material, the ray bends away from the normal. Above the critical angle θc no light can leave: all of it is reflected. This total internal reflection keeps light inside optical fibres.': `عند الانتقال من مادة أكثر كثافة ضوئية إلى أقل كثافة ينكسر الشعاع مبتعدًا عن العمود المقام. وفوق الزاوية الحرجة ${L('θc')} لا يخرج أي ضوء، بل ينعكس كله. وهذا الانعكاس الكلي الداخلي هو ما يُبقي الضوء داخل الألياف البصرية.`,
        'Angle of incidence (from the normal)': 'زاوية السقوط (من العمود المقام)',
        'Refractive indices': 'معاملا الانكسار',
        'Speed of light in the material': 'سرعة الضوء في المادة',
        'Send light from air into glass at 30° and calculate θ₂ before you look.': `أرسل الضوء من الهواء إلى الزجاج بزاوية ${L('30°')} واحسب ${L('θ₂')} قبل أن تنظر.`,
        'Send light from glass into air and find the critical angle.': 'أرسل الضوء من الزجاج إلى الهواء وأوجد الزاوية الحرجة.',
        'Compare the critical angle of water, glass and diamond.': 'قارن الزاوية الحرجة للماء والزجاج والألماس.',
        // Chemistry: reaction rates, equilibrium, galvanic cell
        'Reaction Rates & Collision Theory': 'سرعة التفاعل ونظرية التصادم',
        'Reaction Rates Simulator': 'محاكي سرعة التفاعل',
        'Chemical Equilibrium & Le Chatelier': 'الاتزان الكيميائي ومبدأ لوشاتلييه',
        'Equilibrium Simulator': 'محاكي الاتزان',
        'Galvanic Cell': 'الخلية الجلفانية',
        'Galvanic Cell Simulator': 'محاكي الخلية الجلفانية',
        'Kinetics': 'سرعة التفاعل',
        'Equilibrium': 'الاتزان',
        'Electrochemistry': 'الكيمياء الكهربائية',
        'Preparing reaction rates experiment…': 'جارٍ تحضير تجربة سرعة التفاعل…',
        'Preparing chemical equilibrium experiment…': 'جارٍ تحضير تجربة الاتزان الكيميائي…',
        'Preparing galvanic cell experiment…': 'جارٍ تحضير تجربة الخلية الجلفانية…',
        'Maxwell–Boltzmann Distribution': 'توزيع ماكسويل-بولتزمان',
        'Particles vs Time': 'الجسيمات مقابل الزمن',
        'Particles of A': `جسيمات ${L('A')}`,
        'Particles of B': `جسيمات ${L('B')}`,
        'Activation Energy': 'طاقة التنشيط',
        'Add a catalyst': 'إضافة عامل مساعد',
        'Show collisions': 'إظهار التصادمات',
        'Collisions': 'التصادمات',
        'A–B collisions per second': `تصادمات ${L('A–B')} في الثانية`,
        'Successful collisions per second': 'التصادمات الناجحة في الثانية',
        'Fraction with E ≥ Ea': `نسبة التصادمات ذات ${L('E ≥ Ea')}`,
        'Activation energy in use': 'طاقة التنشيط المستخدمة',
        'Reaction': 'التفاعل',
        'Reaction rate': 'سرعة التفاعل',
        'A remaining': `${L('A')} المتبقي`,
        'B remaining': `${L('B')} المتبقي`,
        'Product AB formed': `الناتج ${L('AB')} المتكوّن`,
        'Reacting': 'يتفاعل',
        'Reaction complete': 'اكتمل التفاعل',
        'Collision theory': 'نظرية التصادم',
        'Particles react only if they collide with at least the activation energy Ea.': `لا تتفاعل الجسيمات إلا إذا تصادمت بطاقة لا تقل عن طاقة التنشيط ${L('Ea')}.`,
        'Higher temperature: faster particles, more collisions, and many more with E ≥ Ea.': `درجة حرارة أعلى: جسيمات أسرع وتصادمات أكثر، وعدد أكبر بكثير منها طاقته ${L('E ≥ Ea')}.`,
        'A catalyst lowers Ea without being used up.': `العامل المساعد يخفض ${L('Ea')} دون أن يُستهلك.`,
        'Predict how the rate changes when you raise the temperature.': 'توقّع كيف تتغيّر سرعة التفاعل عند رفع درجة الحرارة.',
        'For particles to react they must collide, with the right orientation and with at least the activation energy Ea. Most collisions are not energetic enough and the particles just bounce apart.': `لكي تتفاعل الجسيمات يجب أن تتصادم في الاتجاه المناسب وبطاقة لا تقل عن طاقة التنشيط ${L('Ea')}. ومعظم التصادمات لا تملك طاقة كافية فترتد الجسيمات بعيدًا.`,
        'More concentrated reactants collide more often. A higher temperature makes the particles faster, so they collide more often and a much bigger fraction of the collisions has E ≥ Ea (the shaded area under the Maxwell–Boltzmann curve). A catalyst gives a different path with a lower Ea.': `المتفاعلات الأعلى تركيزًا تتصادم أكثر. ودرجة الحرارة الأعلى تجعل الجسيمات أسرع، فتتصادم أكثر وتصبح نسبة أكبر بكثير من التصادمات ذات ${L('E ≥ Ea')} (المساحة المظللة تحت منحنى ماكسويل-بولتزمان). أما العامل المساعد فيوفّر مسارًا آخر بطاقة تنشيط أقل.`,
        'Concentration (number of particles)': 'التركيز (عدد الجسيمات)',
        'Activation energy': 'طاقة التنشيط',
        'Catalyst': 'العامل المساعد',
        'Raise the temperature by 50 K and compare the reaction rate.': `ارفع درجة الحرارة بمقدار ${L('50 K')} وقارن سرعة التفاعل.`,
        'Double the number of A particles and check that the rate roughly doubles.': `ضاعف عدد جسيمات ${L('A')} وتحقّق من أن السرعة تتضاعف تقريبًا.`,
        'Add the catalyst and see how the shaded area changes.': 'أضف العامل المساعد ولاحظ كيف تتغيّر المساحة المظللة.',
        'Concentration vs Time': 'التركيز مقابل الزمن',
        'Forward and Reverse Rates': 'معدلا التفاعل الأمامي والعكسي',
        'Add N₂O₄': `إضافة ${L('N₂O₄')}`,
        'Add NO₂': `إضافة ${L('NO₂')}`,
        'Remove some NO₂': `إزالة بعض ${L('NO₂')}`,
        'Show molecules': 'إظهار الجزيئات',
        'Resume': 'متابعة',
        'Concentrations': 'التراكيز',
        'Colour of the gas': 'لون الغاز',
        'Total pressure': 'الضغط الكلي',
        'Q and K': `${L('Q')} و ${L('K')}`,
        'Reaction quotient': 'حاصل التفاعل',
        'Equilibrium constant': 'ثابت الاتزان',
        'Direction of shift': 'اتجاه الإزاحة',
        'At equilibrium (Q = K)': `في حالة اتزان ${L('(Q = K)')}`,
        'Shifting right (Q < K): more NO₂': `يُزاح نحو اليمين ${L('(Q < K)')}: يزداد ${L('NO₂')}`,
        'Shifting left (Q > K): more N₂O₄': `يُزاح نحو اليسار ${L('(Q > K)')}: يزداد ${L('N₂O₄')}`,
        'Almost colourless': 'شبه عديم اللون',
        'Pale brown': 'بني باهت',
        'Light brown': 'بني فاتح',
        'Brown': 'بني',
        'Dark brown': 'بني داكن',
        "Le Chatelier's principle": 'مبدأ لوشاتلييه',
        'A system at equilibrium shifts to oppose any change made to it.': 'النظام المتزن يُزاح ليعاكس أي تغيير يطرأ عليه.',
        'Only a change in temperature changes the value of K.': `تغيير درجة الحرارة وحده يغيّر قيمة ${L('K')}.`,
        'Predict which way the equilibrium shifts before you change anything.': 'توقّع اتجاه إزاحة الاتزان قبل أن تغيّر أي شيء.',
        'In a closed container the forward and reverse reactions never stop. At equilibrium they go at the same rate, so the concentrations stay constant. The reaction quotient Q then equals the equilibrium constant K.': `في الوعاء المغلق لا يتوقف التفاعلان الأمامي والعكسي أبدًا، وعند الاتزان يحدثان بالمعدل نفسه فتبقى التراكيز ثابتة، ويصبح حاصل التفاعل ${L('Q')} مساويًا لثابت الاتزان ${L('K')}.`,
        'Le Chatelier’s principle: if a change is made, the equilibrium shifts to oppose it. Adding a substance shifts the reaction to use it up. Compressing the gas shifts it towards fewer gas molecules (N₂O₄). The forward reaction is endothermic, so heating shifts it to the right (more brown NO₂) and also changes the value of K.': `مبدأ لوشاتلييه: إذا أُحدث تغيير يُزاح الاتزان ليعاكسه. فإضافة مادة تزيح التفاعل لاستهلاكها، وضغط الغاز يزيحه نحو الجهة ذات الجزيئات الغازية الأقل (${L('N₂O₄')}). والتفاعل الأمامي ماص للحرارة، لذا يزيحه التسخين نحو اليمين (مزيد من ${L('NO₂')} البني) ويغيّر أيضًا قيمة ${L('K')}.`,
        'Volume of the container': 'حجم الوعاء',
        'Enthalpy change of the forward reaction': 'التغيّر في المحتوى الحراري للتفاعل الأمامي',
        'Heat the mixture and explain why it turns darker.': 'سخّن الخليط وفسّر لماذا يصبح لونه أغمق.',
        'Halve the volume. Which way does it shift, and does K change?': `اجعل الحجم نصف قيمته. في أي اتجاه يُزاح الاتزان؟ وهل تتغيّر ${L('K')}؟`,
        'Add NO₂ and watch Q, K and the two rates.': `أضف ${L('NO₂')} وراقب ${L('Q')} و ${L('K')} والمعدلين.`,
        'Cell Voltage vs Time': 'جهد الخلية مقابل الزمن',
        'Ion Concentrations vs Time': 'تراكيز الأيونات مقابل الزمن',
        'Left Half-Cell': 'نصف الخلية الأيسر',
        'Right Half-Cell': 'نصف الخلية الأيمن',
        'Magnesium': 'المغنيسيوم',
        'Iron': 'الحديد',
        'Nickel': 'النيكل',
        'Lead': 'الرصاص',
        'Silver': 'الفضة',
        'Left Solution Concentration': 'تركيز المحلول الأيسر',
        'Right Solution Concentration': 'تركيز المحلول الأيمن',
        'Time Speed': 'سرعة الزمن',
        '1 second = 1 minute': '1 ثانية = 1 دقيقة',
        '1 second = 10 minutes': '1 ثانية = 10 دقائق',
        '1 second = 1 hour': '1 ثانية = 1 ساعة',
        'Show electrons and ions': 'إظهار الإلكترونات والأيونات',
        'Your predicted E°cell': `قيمة ${L('E°cell')} التي تتوقعها`,
        'Close the Switch': 'أغلق المفتاح',
        'Open the Switch': 'افتح المفتاح',
        'The Cell': 'الخلية',
        'Standard cell potential': 'جهد الخلية القياسي',
        'Cell voltage now (Nernst)': `جهد الخلية الآن (${L('Nernst')})`,
        'Anode (oxidation)': 'المصعد (أكسدة)',
        'Cathode (reduction)': 'المهبط (اختزال)',
        'Electrons transferred': 'الإلكترونات المنتقلة',
        'While It Runs': 'أثناء التشغيل',
        'Time running': 'زمن التشغيل',
        'Charge passed': 'الشحنة المارة',
        'Anode mass change': 'التغيّر في كتلة المصعد',
        'Cathode mass change': 'التغيّر في كتلة المهبط',
        'Switch open': 'المفتاح مفتوح',
        'Running: electrons flow from anode to cathode': 'تعمل: تسري الإلكترونات من المصعد إلى المهبط',
        'The cell is flat': 'نفدت طاقة الخلية',
        'Same metal, same concentration: no voltage': 'الفلز نفسه والتركيز نفسه: لا يوجد جهد',
        'How a galvanic cell works': 'كيف تعمل الخلية الجلفانية',
        'The metal with the more negative E° is the anode. It is oxidised and loses mass.': `الفلز ذو ${L('E°')} الأكثر سالبية هو المصعد، يتأكسد وتقل كتلته.`,
        'Electrons flow through the wire from anode to cathode; ions flow through the salt bridge.': 'تسري الإلكترونات في السلك من المصعد إلى المهبط، وتسري الأيونات عبر القنطرة الملحية.',
        'Predict E°cell before you build the cell.': `توقّع ${L('E°cell')} قبل أن تبني الخلية.`,
        'A galvanic cell turns a spontaneous redox reaction into electricity. The metal with the lower (more negative) reduction potential is the anode: it is oxidised and dissolves. The other is the cathode: its ions are reduced and plate onto it.': 'تحوّل الخلية الجلفانية تفاعل أكسدة واختزال تلقائيًا إلى كهرباء. الفلز ذو جهد الاختزال الأقل (الأكثر سالبية) هو المصعد: يتأكسد ويذوب. والآخر هو المهبط: تُختزل أيوناته وتترسب عليه.',
        'Electrons flow through the wire from the anode to the cathode. In the salt bridge, negative ions move towards the anode and positive ions towards the cathode, keeping both solutions neutral. As the cell runs, the concentrations change and the voltage slowly falls (Nernst equation).': 'تسري الإلكترونات في السلك من المصعد إلى المهبط. وفي القنطرة الملحية تتحرك الأيونات السالبة نحو المصعد والموجبة نحو المهبط، فيبقى المحلولان متعادلين. ومع تشغيل الخلية تتغيّر التراكيز وينخفض الجهد ببطء (معادلة نيرنست).',
        'Standard reduction potential': 'جهد الاختزال القياسي',
        'Faraday constant, 96 485 C/mol': `ثابت فاراداي، ${L('96 485 C/mol')}`,
        'Molar mass of the metal': 'الكتلة المولية للفلز',
        'Build the Daniell cell (Zn and Cu) and check that E°cell = 1.10 V.': `ابنِ خلية دانيال (${L('Zn')} و ${L('Cu')}) وتحقّق من أن ${L('E°cell = 1.10 V')}.`,
        'Which pair of metals gives the largest voltage?': 'أي زوج من الفلزات يعطي أكبر جهد؟',
        'Run the cell and explain why the copper solution gets paler.': 'شغّل الخلية وفسّر لماذا يصبح محلول النحاس أفتح لونًا.',
        // Chemistry: flame test, calorimetry
        'Flame Test & Emission Spectra': 'اختبار اللهب وأطياف الانبعاث',
        'Flame Test Simulator': 'محاكي اختبار اللهب',
        'Calorimetry: Specific Heat': 'المسعر: الحرارة النوعية',
        'Calorimetry Simulator': 'محاكي المسعر',
        'Atomic Structure': 'تركيب الذرة',
        'Thermochemistry': 'الكيمياء الحرارية',
        'Preparing flame test experiment…': 'جارٍ تحضير تجربة اختبار اللهب…',
        'Preparing calorimetry experiment…': 'جارٍ تحضير تجربة المسعر…',
        'Emission Spectrum': 'طيف الانبعاث',
        'Photon Energy of Each Line': 'طاقة الفوتون لكل خط',
        'Metal Salt': 'ملح الفلز',
        'Lithium chloride': 'كلوريد الليثيوم',
        'Sodium chloride': 'كلوريد الصوديوم',
        'Potassium chloride': 'كلوريد البوتاسيوم',
        'Calcium chloride': 'كلوريد الكالسيوم',
        'Strontium chloride': 'كلوريد السترونشيوم',
        'Barium chloride': 'كلوريد الباريوم',
        'Copper(II) chloride': 'كلوريد النحاس (II)',
        'Unknown salt': 'ملح مجهول',
        'Show the atom model': 'إظهار نموذج الذرة',
        'Which metal is in the unknown salt?': 'ما الفلز الموجود في الملح المجهول؟',
        'Choose…': 'اختر…',
        'Lithium': 'الليثيوم',
        'Strontium': 'السترونشيوم',
        'Barium': 'الباريوم',
        'Put the Loop in the Flame': 'ضع الحلقة في اللهب',
        'Take the Loop Out': 'أخرج الحلقة',
        'Clean the Loop': 'نظّف الحلقة',
        'The Flame': 'اللهب',
        'Flame colour': 'لون اللهب',
        'Visible lines in the spectrum': 'الخطوط المرئية في الطيف',
        'The Brightest Line': 'أسطع خط',
        'Photon energy in electronvolts': 'طاقة الفوتون بالإلكترون فولت',
        'Electrons are excited and emit light': 'الإلكترونات مُثارة وتطلق ضوءًا',
        'Loop out of the flame': 'الحلقة خارج اللهب',
        'Dip the loop in the salt and hold it in the flame': 'اغمس الحلقة في الملح وضعها في اللهب',
        'Crimson red': 'أحمر قرمزي',
        'Bright yellow-orange': 'أصفر برتقالي ساطع',
        'Lilac (pale purple)': 'بنفسجي فاتح',
        'Orange-red': 'أحمر برتقالي',
        'Pale green': 'أخضر فاتح',
        'Blue-green': 'أخضر مزرق',
        'Why flames have colours': 'لماذا تتلوّن اللهب',
        'Heat excites electrons to higher energy levels. When they fall back, they emit photons.': 'تُثير الحرارة الإلكترونات إلى مستويات طاقة أعلى، وعندما تعود تطلق فوتونات.',
        'Each element has its own energy levels, so its own colours: a fingerprint of the element.': 'لكل عنصر مستويات طاقة خاصة به، ولذلك ألوان خاصة به: بصمة العنصر.',
        'Predict the flame colour before you test the salt.': 'توقّع لون اللهب قبل أن تختبر الملح.',
        'In the hot flame, electrons in the metal atoms absorb energy and jump to higher energy levels (an excited state). They quickly fall back to lower levels and give out the difference in energy as a photon of light.': 'في اللهب الساخن تمتص الإلكترونات في ذرات الفلز طاقة فتنتقل إلى مستويات طاقة أعلى (حالة الإثارة)، ثم تعود بسرعة إلى مستويات أدنى وتطلق فرق الطاقة على شكل فوتون ضوئي.',
        'The energy levels are different for every element, so each one gives out its own set of wavelengths: its line spectrum. The mixture of these lines gives the flame its colour, which is why flame tests and spectra can identify metals.': 'تختلف مستويات الطاقة من عنصر لآخر، لذا يطلق كل عنصر مجموعة أطوال موجية خاصة به: طيفه الخطي. ومزيج هذه الخطوط يعطي اللهب لونه، ولهذا يمكن تمييز الفلزات باختبار اللهب والأطياف.',
        'Energy of the photon': 'طاقة الفوتون',
        'Frequency of the light': 'تردد الضوء',
        'Speed of light, 3.00 × 10⁸ m/s': `سرعة الضوء، ${L('3.00 × 10⁸ m/s')}`,
        'Compare the flames of lithium and strontium. They look alike: how can the spectroscope tell them apart?': 'قارن لهبي الليثيوم والسترونشيوم. إنهما متشابهان: كيف يميّز المطياف بينهما؟',
        'Calculate the energy of a photon from the sodium line at 589 nm.': `احسب طاقة فوتون من خط الصوديوم عند ${L('589 nm')}.`,
        'Identify the unknown salt using its flame and its spectrum.': 'حدّد الملح المجهول باستخدام لهبه وطيفه.',
        'Temperature vs Time': 'درجة الحرارة مقابل الزمن',
        'Heat Transferred': 'الحرارة المنتقلة',
        'Aluminium': 'الألومنيوم',
        'Titanium': 'التيتانيوم',
        'Mass of Metal': 'كتلة الفلز',
        'Starting Temperature of Metal': 'درجة حرارة الفلز الابتدائية',
        'Mass of Water': 'كتلة الماء',
        'Starting Temperature of Water': 'درجة حرارة الماء الابتدائية',
        'Perfect insulation (no heat lost)': 'عزل تام (بلا فقد للحرارة)',
        'Your predicted final temperature': 'درجة الحرارة النهائية التي تتوقعها',
        'Your calculated specific heat': 'الحرارة النوعية التي حسبتها',
        'Transfer the Metal': 'انقل الفلز',
        'Temperatures': 'درجات الحرارة',
        'Metal temperature': 'درجة حرارة الفلز',
        'Water temperature': 'درجة حرارة الماء',
        'ΔT of the water': `${L('ΔT')} للماء`,
        'ΔT of the metal': `${L('ΔT')} للفلز`,
        'Heat': 'الحرارة',
        'Heat lost by the metal': 'الحرارة المفقودة من الفلز',
        'Heat gained by the water': 'الحرارة المكتسبة للماء',
        'Specific heat of the metal': 'الحرارة النوعية للفلز',
        'Metal heating in boiling water': 'الفلز يسخن في الماء المغلي',
        'Moving the metal into the calorimeter': 'نقل الفلز إلى المسعر',
        'Heat flows from the metal to the water': 'تنتقل الحرارة من الفلز إلى الماء',
        'Thermal equilibrium: same temperature': 'اتزان حراري: درجة الحرارة نفسها',
        'Heat lost = heat gained': 'الحرارة المفقودة = الحرارة المكتسبة',
        "The water's specific heat is 4.184 J/g·°C. Heat flows from hot to cold until both have the same temperature.": `الحرارة النوعية للماء ${L('4.184 J/g·°C')}. تنتقل الحرارة من الساخن إلى البارد حتى تتساوى درجتا الحرارة.`,
        'Predict the final temperature of the water.': 'توقّع درجة الحرارة النهائية للماء.',
        'Heat always flows from the hotter object to the colder one until both reach the same final temperature. In an insulated calorimeter no heat is lost, so the heat lost by the hot metal equals the heat gained by the water.': 'تنتقل الحرارة دائمًا من الجسم الأسخن إلى الأبرد حتى يصلا إلى درجة الحرارة النهائية نفسها. وفي المسعر المعزول لا تُفقد حرارة، لذا تساوي الحرارة التي يفقدها الفلز الساخن الحرارة التي يكتسبها الماء.',
        'Water has a high specific heat (4.184 J/g·°C), so its temperature rises only a little. Measuring the masses and the temperature changes lets you calculate the specific heat of the metal, a property that helps identify it.': `للماء حرارة نوعية عالية (${L('4.184 J/g·°C')})، لذا ترتفع درجة حرارته قليلًا فقط. وقياس الكتل والتغيّرات في درجات الحرارة يتيح حساب الحرارة النوعية للفلز، وهي خاصية تساعد على تمييزه.`,
        'Heat energy': 'الطاقة الحرارية',
        'Specific heat': 'الحرارة النوعية',
        'Temperature change, T(final) − T(initial)': `التغيّر في درجة الحرارة، ${L('T(final) − T(initial)')}`,
        'Predict the final temperature for 50 g of aluminium at 100 °C in 100 g of water at 20 °C.': `توقّع درجة الحرارة النهائية لـ ${L('50 g')} من الألومنيوم عند ${L('100 °C')} في ${L('100 g')} من الماء عند ${L('20 °C')}.`,
        'Compare copper and aluminium of the same mass. Which warms the water more, and why?': 'قارن النحاس والألومنيوم بالكتلة نفسها. أيهما يسخّن الماء أكثر، ولماذا؟',
        'Use the unknown metal: calculate c and identify the metal.': `استخدم الفلز المجهول: احسب ${L('c')} وحدّد الفلز.`,
        // Theory: gas laws
        'An ideal gas obeys PV = nRT. Pressure comes from the particles colliding with the walls of the container.':
            `يخضع الغاز المثالي للعلاقة ${L('PV = nRT')}، وينشأ الضغط من اصطدام الجسيمات بجدران الوعاء.`,
        "Holding one variable constant gives Boyle's law, Charles's law and Gay-Lussac's law. Real gases depart from the ideal model at high pressure and low temperature.":
            'تثبيت أحد المتغيرات يعطي قانون بويل وقانون شارل وقانون جاي-لوساك، وتنحرف الغازات الحقيقية عن النموذج المثالي عند الضغط المرتفع ودرجة الحرارة المنخفضة.',
        'Amount of gas': 'كمية الغاز',
        'Halve the volume at constant temperature and check that the pressure doubles.': 'اجعل الحجم نصف قيمته عند ثبوت درجة الحرارة وتحقّق من تضاعف الضغط.',
        'Switch to the Van der Waals model and compare it with the ideal gas.': 'انتقل إلى نموذج فان دير فالس وقارنه بالغاز المثالي.',
    };

    // ---------- Patterns for strings that contain changing numbers
    const RESTITUTION = { 'Elastic': 'مرن', 'Inelastic': 'عديم المرونة', 'Partially Elastic': 'مرن جزئيًا' };
    const PATTERNS = [
        [/^(\d+) interactive simulations$/, (m) => `${m[1]} محاكاة تفاعلية`],
        [/^(\d+) experiments?$/, (m) => `${m[1]} تجارب`],
        [/^(\d+) turns$/, (m) => `${m[1]} لفة`],
        [/^(\d+) h (\d+) min$/, (m) => `${m[1]} ساعة ${m[2]} دقيقة`],
        [/^(\d+) min$/, (m) => `${m[1]} دقيقة`],
        [/^([A-Z][a-z]?) \((left|right)\)$/, (m) => `${L(m[1])} (${m[2] === 'left' ? 'اليسار' : 'اليمين'})`],
        [/^Ball (\d+)$/, (m) => `الكرة ${m[1]}`],
        [/^Weight (\d+)$/, (m) => `الثقل ${m[1]}`],
        [/^Force (\d+) \(Block (\d+)\)$/, (m) => `القوة ${m[1]} (الجسم ${m[2]})`],
        [/^([\d.]+) \((Elastic|Inelastic|Partially Elastic)\)$/, (m) => `${m[1]} (${RESTITUTION[m[2]]})`],
    ];

    const ARABIC = /[؀-ۿ]/;
    const HAS_TEXT = /[A-Za-z0-9]/;
    // Never translate inside these (formulas, symbols, brand mark, toggle label)
    const NO_TRANSLATE = '.formula, .formula-line, sub, sup, [data-i18n-skip], [data-i18n], [data-i18n-html], script, style, canvas';
    // Elements that are already isolated left-to-right in CSS (numbers/units)
    const LTR_BOX = '.stat-value, .info-value, .zoom-level, .value-display span, .btn-gas';

    function normalise(s) {
        return s.replace(/\s+/g, ' ').trim();
    }

    function lookup(text) {
        if (Object.prototype.hasOwnProperty.call(DICT, text)) return DICT[text];
        for (const [re, fn] of PATTERNS) {
            const m = text.match(re);
            if (m) return fn(m);
        }
        // "Label (unit)" → translated label + left-to-right "(unit)"
        const paren = text.match(/^(.*?)\s*(\([^()]*\))$/);
        if (paren && Object.prototype.hasOwnProperty.call(DICT, paren[1])) {
            return `${DICT[paren[1]]} ${L(paren[2])}`;
        }
        return null;
    }

    // Arabic text for one English text node, or null to leave it alone.
    function translateText(raw, parent) {
        const text = normalise(raw);
        if (!text || ARABIC.test(text) || !HAS_TEXT.test(text)) return null;
        const lead = raw.match(/^\s*/)[0] ? ' ' : '';
        const trail = raw.match(/\s*$/)[0] ? ' ' : '';
        const ar = lookup(text);
        if (ar !== null) return lead + ar + trail;
        // Untranslated scientific text (e.g. " = r × F × sin(θ)", "Στ = 0")
        // sitting in a right-to-left sentence: keep it left-to-right.
        if (parent && parent.closest(LTR_BOX)) return null;
        return lead + L(text) + trail;
    }

    // ---------- State
    let lang = 'en';
    const original = new WeakMap();   // Text node → { en, ar }

    function processTextNode(node) {
        const parent = node.parentElement;
        if (!parent || parent.closest(NO_TRANSLATE)) return;
        const current = node.nodeValue;
        const saved = original.get(node);
        if (lang === 'ar') {
            if (saved && current === saved.ar) return;
            const ar = translateText(current, parent);
            if (ar === null || ar === current) return;
            original.set(node, { en: current, ar });
            node.nodeValue = ar;
        } else if (saved) {
            if (current === saved.ar) node.nodeValue = saved.en;
            original.delete(node);
        }
    }

    const ATTRS = ['title', 'placeholder', 'aria-label'];

    function processAttributes(el) {
        if (el.closest('[data-i18n-skip]')) return;
        ATTRS.forEach(attr => {
            if (!el.hasAttribute(attr)) return;
            const store = `i18nOrig${attr.replace(/-./g, s => s[1].toUpperCase()).replace(/^./, c => c.toUpperCase())}`;
            if (lang === 'ar') {
                const en = el.dataset[store] || el.getAttribute(attr);
                const ar = lookup(normalise(en));
                if (ar) {
                    el.dataset[store] = en;
                    el.setAttribute(attr, ar.replace(/[⁦⁩]/g, ''));
                }
            } else if (el.dataset[store]) {
                el.setAttribute(attr, el.dataset[store]);
                delete el.dataset[store];
            }
        });
    }

    function processKeyed(root) {
        root.querySelectorAll('[data-i18n], [data-i18n-html]').forEach(el => {
            const html = el.hasAttribute('data-i18n-html');
            const key = el.getAttribute(html ? 'data-i18n-html' : 'data-i18n');
            if (!(key in KEYED)) return;
            if (lang === 'ar') {
                if (el.dataset.i18nOrig === undefined) el.dataset.i18nOrig = html ? el.innerHTML : el.textContent;
                if (html) el.innerHTML = KEYED[key]; else el.textContent = KEYED[key];
            } else if (el.dataset.i18nOrig !== undefined) {
                if (html) el.innerHTML = el.dataset.i18nOrig; else el.textContent = el.dataset.i18nOrig;
                delete el.dataset.i18nOrig;
            }
        });
    }

    function walk(root) {
        if (root.nodeType === Node.TEXT_NODE) {
            processTextNode(root);
            return;
        }
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        processAttributes(root);
        root.querySelectorAll('[title], [placeholder], [aria-label]').forEach(processAttributes);
        const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (tw.nextNode()) nodes.push(tw.currentNode);
        nodes.forEach(processTextNode);
    }

    // ---------- Document title ("Pendulum - VX Simulator")
    let originalTitle = null;
    function processTitle() {
        if (originalTitle === null) originalTitle = document.title;
        if (lang !== 'ar') { document.title = originalTitle; return; }
        const parts = originalTitle.split(' - ');
        document.title = parts.map(p => (DICT[p.trim()] || p).replace(/[⁦⁩]/g, '')).join(' - ');
    }

    // ---------- Toggle button
    function updateToggle() {
        const btn = document.getElementById('langToggle');
        if (!btn) return;
        const label = btn.querySelector('.lang-label');
        if (label) label.textContent = lang === 'ar' ? 'EN' : 'عربي';
        btn.setAttribute('aria-label', lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية');
        btn.setAttribute('title', lang === 'ar' ? 'English' : 'العربية');
    }

    function apply(newLang) {
        lang = newLang === 'ar' ? 'ar' : 'en';
        document.documentElement.lang = lang;
        // Arabic mirrors the page layout (text on the right). Canvases, sliders, the
        // periodic table and formulas are kept left-to-right in CSS.
        document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
        document.documentElement.classList.toggle('lang-ar', lang === 'ar');
        processKeyed(document);
        walk(document.body);
        processTitle();
        updateToggle();
        try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) { /* storage unavailable */ }
    }

    // Translate text the simulations add or change after load.
    const observer = new MutationObserver(mutations => {
        if (lang !== 'ar') return;
        for (const m of mutations) {
            if (m.type === 'characterData') {
                processTextNode(m.target);
            } else {
                m.addedNodes.forEach(n => walk(n));
            }
        }
    });

    function init() {
        let saved = 'en';
        try { saved = localStorage.getItem(STORAGE_KEY) || 'en'; } catch (e) { /* ignore */ }
        apply(saved);
        observer.observe(document.body, { childList: true, subtree: true, characterData: true });
        const btn = document.getElementById('langToggle');
        if (btn) btn.addEventListener('click', () => apply(lang === 'ar' ? 'en' : 'ar'));
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    window.VXi18n = { setLanguage: apply, get language() { return lang; } };
})();
