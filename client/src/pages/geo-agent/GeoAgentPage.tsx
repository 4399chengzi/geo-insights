import React, { useEffect } from 'react';

import { APP_SHELL_HTML } from './appShell';
import { mountGeoApp } from './runtime';
import '@client/src/styles/legacy-app.css';

const GeoAgentPage: React.FC = () => {
  useEffect(() => {
    document.title = 'GEO 洞察 & 决策 智能体平台';
    if('scrollRestoration' in history)history.scrollRestoration='manual';
    const cleanup = mountGeoApp();
    return ()=>{
      cleanup();
      if('scrollRestoration' in history)history.scrollRestoration='auto';
    };
  }, []);
  return <div dangerouslySetInnerHTML={{ __html: APP_SHELL_HTML }} />;
};

export default GeoAgentPage;
