import PixiStage from './components/PixiStage.jsx';

export default function App() {
	return (
		<div className="app-shell">
			<div className="phone-frame">
				<header className="app-header">
					<div>
						<p className="eyebrow">Welcome to</p>
						<h1>COSMOS</h1>
					</div>
					<span className="status-pill">Online</span>
				</header>
				<section className="stage-wrap">
					<PixiStage width={390} height={640} />
				</section>
			</div>
		</div>
	);
}

