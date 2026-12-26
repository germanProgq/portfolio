import { bind } from './bind.ts';
import type { Words } from './words.ts';

export const en: Words = bind({
	lang: 'en',
	title: 'German Vinokurov, systems and full-stack engineer',
	description:
		'Rust, C++ and TypeScript engineer, and a Grade 3 lathe operator. Seven jobs turned into one steel part, and nine projects cut from the same bar.',
	nav: {
		label: 'Main',
		skip: 'Skip to the text',
		top: 'German Vinokurov',
		work: 'Work',
		projects: 'Projects',
		contact: 'Contact',
		other: { label: 'RU: Русский', name: 'RU' },
		sound: 'Sound',
		rail: 'Go to a job or a project'
	},
	hero: {
		title: 'Close to the metal.',
		lead: ['I’m German Vinokurov, a systems and full-\u2060stack engineer, now a senior developer at ', 'Positron', '. I work in Rust, C++ and TypeScript, and I’m also a Grade 3 lathe operator.'],
		story: ['So I’m turning my career into a steel part. Scroll to cut it, or go straight to ', 'the drawing', '.'],
		sheet: 'Straight to the drawing',
		mail: 'Email me',
		cv: 'Download CV'
	},
	work: {
		title: 'Work',
		jobs: [
			{
				id: 'aztpa',
				company: 'AZTPA',
				role: 'Automation and embedded systems engineer, seasonal',
				when: 'Summer\u00a02023 and\u00a0summer\u00a02024',
				where: 'Russia',
				tools: [],
				points: [
					'Used 20% less sheet metal by rolling small sheets out to size, like dough, instead of trimming big ones down.',
					'Set up and diagnosed PLCs, sensors and production equipment. Wrote the production-tracking software for a team of 8.'
				],
				fact: 'Less metal, on\u00a0purpose'
			},
			{
				id: 'ctr',
				company: 'CTR Strategy',
				role: 'Software engineer intern',
				when: 'December\u00a02024 to\u00a0March\u00a02025',
				where: 'Remote',
				tools: ['Python'],
				points: [
					'Built the funnel’s wide end: client landing pages, forms, conversion tracking in Google Tag Manager and Analytics.',
					'And the narrow end: Node.js and Python scripts that pour the filled-in forms into the CRM\u00a0and\u00a0analytics.'
				],
				fact: 'Marketing calls it a\u00a0funnel'
			},
			{
				id: 'ayuniqa',
				company: 'Ayuniqa',
				role: 'Full-stack developer',
				when: 'June\u00a02025 to\u00a0January\u00a02026',
				where: 'Israel, hybrid',
				tools: ['C++', 'Rust'],
				points: [
					'Cut game loading from minutes to near-\u2060instant: fetch just the first screen instead of a gigabyte, decode it in C++ WebAssembly,\u00a0cache\u00a0it.',
					'Wrote a new slot-reel engine in Rust with configurable values. It shipped in a couple of games and became the team’s standard.',
					'Built the math and frontend of 2 slot games, and the backend of one.',
					'Around the games: Node.js and MongoDB services, React dashboards for the catalog, content, support and QA.'
				],
				fact: 'Three reels, one\u00a0Rust\u00a0engine'
			},
			{
				id: 'levare',
				company: 'Levare',
				role: 'Full-stack developer',
				when: 'January to\u00a0May\u00a02026',
				where: 'Remote',
				tools: ['C++', 'C#'],
				points: [
					'Wrote a C/C++ service that listens to drives and sensors via Modbus and SCADA and turns their telemetry into trends and alerts on the dashboards.',
					'Built ASP.NET Core (C#) REST APIs for the web and admin tools, in step with the ERP and other internal systems.'
				],
				fact: 'Telemetry you can touch'
			},
			{
				id: 'pando',
				company: 'Pando Electric',
				role: 'Python developer',
				when: 'May to\u00a0June\u00a02026',
				where: 'Remote',
				tools: ['Python'],
				points: [
					'Put about 50 EV chargers and smart outlets on one dashboard: their usage, access and billing events come in over OCPP.',
					'Built the FastAPI backend behind it: charging sessions, users, billing.'
				],
				fact: 'Every charger got its\u00a0groove'
			},
			{
				id: 'market',
				company: 'Crypto market maker',
				role: 'Rust and C++ developer, contract',
				when: 'July to\u00a0August\u00a02026',
				where: 'Remote, name confidential',
				tools: ['Rust', 'C++'],
				points: [
					'Cut order latency from about 50\u00a0ms to about 10\u00a0ms by reworking the order path of an old Rust and C++ trading system.',
					'Got the exchange connectors to stay connected: WebSocket and REST, reconnects, order-book sync.',
					'Fixed bugs where bugs cost money: quoting, order handling, inventory and risk checks.'
				],
				fact: '15 exchanges'
			},
			{
				id: 'positron',
				company: 'Positron',
				role: 'Senior full-stack developer',
				when: 'August\u00a02026 to\u00a0now',
				where: 'Moscow, hybrid',
				tools: ['Rust'],
				points: [
					'I own the rebuild of a legacy 1C-Bitrix portal for 6,000+ business clients, end to end: architecture, Rust backend, React Native / Expo app, WebAssembly modules.',
					'Moving 6+ approval and reporting workflows off paper and into the portal, so nobody has to re-type forms by hand.'
				],
				fact: 'This thread is still\u00a0running'
			}
		]
	},
	part: {
		title: 'Seven jobs, one part.',
		text: 'The first is at the free end, the current one still in the chuck. Pick a job to see it up close.',
		with: 'Cut with'
	},
	made: {
		title: 'Projects',
		tools: 'Built with',
		projects: [
			{
				id: 'moex',
				name: 'MOEX AI Hackathon',
				when: 'May to June 2026',
				about: 'An AI trading agent for the Moscow Exchange. Third of 50\u00a0teams, and my team was me.',
				tools: 'Rust, Python, PyTorch',
				points: [
					'Grew a portfolio of 1 million virtual rubles by about 3% in a simulated trading round.',
					'An LLM agent with market-data and order tools steers a reinforcement-learning trading policy.',
					'Wrote the execution engine and the market-\u2060data pipeline in Rust and Python, with 140+\u00a0tests.'
				]
			},
			{
				id: 'milky',
				name: 'Milky',
				when: '2025 to now',
				about: 'My own VPN, formerly StarsVPN. Rewritten from Rust to\u00a0C++. Yes, in that direction.',
				tools: 'C++23, C23, SQLite, TypeScript, SvelteKit, Bash',
				points: [
					'Grew it to about 50 paying users. A team of 6 works on it now, and the code is my part.',
					'The backend is C++23: accounts, payments, the API and a Telegram bot. The low-level networking is C, the website SvelteKit.',
					'42,000+ lines and 2,000+ automated checks. The C and C++ ones run under ASan and UBSan.'
				],
				link: { href: 'https://milky.network', label: 'milky.network' }
			},
			{
				id: 'messenger',
				name: 'P2P Encrypted Messenger',
				when: 'January 2026',
				about: 'A messenger with nobody in the middle. One C++\u00a0core, two\u00a0apps on top.',
				tools: 'C++17, OpenSSL, SQLite, Rust, Tauri, React Native',
				points: [
					'The core does end-\u2060to-\u2060end encryption (X3DH, Double Ratchet), encrypted SQLite storage and peer-\u2060to-\u2060peer transport.',
					'The desktop app (Tauri) and the mobile one (React Native) talk to it through a C interface.',
					'12 CTest suites, from single modules to a whole conversation between devices.'
				],
				link: { href: 'https://github.com/germanProgq/p2pchat', label: 'Code on GitHub' }
			},
			{
				id: 'auctions',
				name: 'Telegram Gift Auctions',
				when: 'January 2026',
				about: 'A hackathon backend. Going once, going twice, charged once.',
				tools: 'TypeScript, Node.js, Fastify, MongoDB, Redis, GraphQL, Vitest',
				points: [
					'Multi-round auctions on seven services, among them an append-only ledger, a crypto gateway and a signer.',
					'Every state change is idempotent: a retry can never charge twice.',
					'GraphQL and Swagger APIs, live metrics, load tests, 87 Vitest tests. 29 of the\u00a042\u00a0commits are mine.'
				],
				link: { href: 'https://github.com/germanProgq/crypto-hackathon', label: 'Code on GitHub' }
			},
			{
				id: 'residents',
				name: 'HOA Resident Portal',
				when: 'December 2025',
				about: 'One door to a housing association: documents, dues, meter\u00a0readings, requests.',
				tools: 'C++17, PostgreSQL, OpenSSL, React, TypeScript, Docker',
				points: [
					'A C++17 backend in 7\u00a0modules, a React frontend.',
					'Deployed with Docker Compose on a VPS. If it falls over, a script picks it up again.'
				],
				link: { href: 'https://github.com/germanProgq/novoye-devyatkino-hoa', label: 'Code on GitHub' }
			},
			{
				id: 'promdesign',
				name: 'PromDesign',
				when: '2026',
				about: 'A NUST MISIS conference website for a tough crowd: 300+\u00a0designers, engineers and researchers.',
				tools: 'Tilda',
				points: [
					'Led development in a team of 3.',
					'A designer drew it, a second developer and I built it: design sprint, exhibition, talks, registration.'
				]
			},
			{
				id: 'delivery',
				name: 'Ozon Last-\u2060Mile Delivery',
				when: 'August 2025',
				about: 'A hackathon model that decides where the courier goes next.',
				tools: 'Python, PyTorch, graph neural networks, reinforcement learning',
				points: [
					'Trained a graph neural network with an actor-\u2060critic policy and an attention decoder.',
					'Wrote the training, constrained decoding, fast inference and route-\u2060quality analytics, all\u00a0in\u00a0Python.'
				]
			},
			{
				id: 'traffic',
				name: 'TACS Traffic Control',
				when: 'June 2025',
				about: 'A traffic light that watches the road and decides for itself when to go green.',
				tools: 'C++17, CMake, computer vision, reinforcement learning',
				points: [
					'Kalman filters track the vehicles, an actor-\u2060critic policy times the signals.',
					'Wrote the neural networks from scratch, no ML framework, plus a simulator and 25 tests.'
				],
				link: { href: 'https://github.com/germanProgq/TACS', label: 'Code on GitHub' }
			},
			{
				id: 'veltos',
				name: 'Veltos.tech',
				when: 'August 2026 to now',
				about: 'Now the projects. First, a product studio I run with partners.',
				tools: 'React, Next.js, TypeScript, Go, Rust, Flutter',
				points: [
					'Took 4+ client projects from design handoff to launch: websites, web and mobile apps, Telegram Mini Apps.',
					'Hosting and support stay with us.'
				],
				link: { href: 'https://veltos.tech', label: 'veltos.tech' }
			}
		]
	},
	turn: {
		title: 'Your turn.',
		text: 'Press on the bar and drag: the tool follows your hand.',
		pad: 'Lathe with one last steel bar. Press and drag to cut it.',
		fresh: 'New bar',
		receipt: 'Get your receipt',
		saved: 'Your receipt is saved.',
		slip: {
			file: 'German-Vinokurov-receipt.png',
			shop: ['German’s', 'Lathe'],
			motto: 'Parts made while you wait. By you.',
			item: '1 × one-off steel part',
			stick: '1 × very expensive stick',
			step: 'Step',
			groove: 'Groove',
			more: { one: '+ # more groove, on the house', few: '+ # more grooves, on the house', other: '+ # more grooves, on the house' },
			length: 'Length',
			thin: 'Thinnest place',
			gone: 'Turned into chips',
			mm: 'mm',
			kg: 'kg',
			total: 'Total',
			price: '1 interview',
			pay: 'No cash, no cards. Pay by email:',
			notes: ['No refunds. Steel does not grow back.', 'Fingers returned: 10. Please count them before you leave.'],
			code: 'This bar code is your part.\nAny shop till can read it.',
			thanks: 'Thank you for chipping in.'
		}
	},
	notes: [
		{ id: 'part', name: 'Part', text: 'German Vinokurov' },
		{ id: 'role', name: 'Description', text: 'Systems and full-\u2060stack engineer.' },
		{ id: 'place', name: 'Location', text: 'Israel. Open to relocation and business travel.' },
		{ id: 'material', name: 'Material', office: 'Programming', text: 'C++, Rust, TypeScript, Python, C#, SQL.' },
		{ id: 'tooling', name: 'Tooling', office: 'Frameworks', text: 'React, React Native, Next.js, Node.js, FastAPI, Axum, ASP.NET\u00a0Core.' },
		{ id: 'holding', name: 'Workholding', office: 'Data and infrastructure', text: 'PostgreSQL, MongoDB, Redis, Docker, Linux, Git.' },
		{ id: 'special', name: 'Special tools', office: 'Specialized', text: 'WebAssembly, PyTorch, machine learning, reinforcement learning, Modbus, OCPP.' },
		{
			id: 'education',
			name: 'Heat treatment',
			office: 'Education',
			text: 'National University of Science and Technology MISIS, Moscow.\nBachelor’s in Applied Informatics (Computer Science), expected\u00a02027.'
		},
		{
			id: 'awards',
			name: 'Inspection',
			office: 'Awards',
			text: '3rd place of 50\u00a0teams, MOEX AI Hackathon, Moscow Exchange, June\u00a02026.\nFinalist (top\u00a0200), Battle of Universities, Yandex Young Con, June\u00a02025.\nParticipant, IT Purple Hack, MIPT, April\u00a02026.'
		},
		{ id: 'languages', name: 'Languages', text: 'Russian (native), English (fluent, IELTS Academic\u00a08.0, November\u00a02026), Hebrew\u00a0(basic).' },
		{ id: 'licences', name: 'Licensed for', text: 'Lathes (turner, Grade\u00a03) and cars (category\u00a0B).' }
	],
	revisions: { name: 'Revisions', office: 'Experience', marks: 'ABCDEFG', heads: { mark: 'Rev.', when: 'Date', company: 'Company', role: 'Role' } },
	block: {
		title: 'Contact',
		approved: 'Approved by',
		empty: 'Sign here',
		before: 'All the other fields are filled in.',
		after: 'That was the last empty field.',
		mail: 'Email me',
		cv: 'Download CV',
		elsewhere: 'Elsewhere'
	}
});
