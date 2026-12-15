import { RequestDetail } from "@/components/RequestDetail";
import { RequestList } from "@/components/RequestList";
import { SessionsView } from "@/components/SessionsView";
import { Settings } from "@/components/Settings";
import { Button } from "@repo/ui/components/button";
import { ThemeIcon, useThemeCycle } from "@repo/ui/theme-cycle";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@repo/ui/components/resizable";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@repo/ui/components/tabs";
import { URLInspector } from "@/components/URLInspector";
import { DEFAULT_SETTINGS, getSettings, updateSettings } from "@repo/db/settings";
import { isDevMode } from "@/lib/extension";
import { useNetworkCapture } from "@/hooks/useNetworkCapture";
import { garbageCollectRequests, updateGCConfig, useRequestStore } from "@repo/db";
import { Globe, Layers, Link2, List, Settings as SettingsIcon, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

export default function App() {
  const [mainTab, setMainTab] = useState("requests");
  const [viewMode, setViewMode] = useState<"grouped" | "flat">("grouped");
  const [jwtHeaders, setJwtHeaders] = useState<string[]>(DEFAULT_SETTINGS.jwtHeaders);
  const [tokenPrefixes, setTokenPrefixes] = useState<string[]>(DEFAULT_SETTINGS.tokenPrefixes);
  const [sessionRetentionHours, setSessionRetentionHours] = useState<number>(
    DEFAULT_SETTINGS.sessionRetentionHours,
  );
  const [maxRequestsPerEndpoint, setMaxRequestsPerEndpoint] = useState<number>(
    DEFAULT_SETTINGS.maxRequestsPerEndpoint,
  );
  const [maxTotalRequests, setMaxTotalRequests] = useState<number>(
    DEFAULT_SETTINGS.maxTotalRequests,
  );
  const [copyIncludeBodies, setCopyIncludeBodies] = useState<boolean>(
    DEFAULT_SETTINGS.copyIncludeBodies,
  );
  const { mode: themeMode, cycle: cycleTheme, title: themeTitle } = useThemeCycle();

  const {
    requests,
    filteredRequests,
    filteredGroupedRequests,
    filters,
    setFilters,
    routeSegments,
    selectedRequest,
    setSelectedRequest,
    // Multi-select for copy
    selectedIds,
    toggleSelected,
    clearSelection,
    // Mark/bookmark
    markedIds,
    toggleMarked,
    // Copy helper
    getRequestsForCopy,
    // Mutations
    addRequest,
    onNavigate,
    clearRequests,
    clearDomain,
    clearPage,
    cleanupOldSessions,
    domainGroups,
    currentPageUrl,
  } = useRequestStore();

  useNetworkCapture(addRequest, onNavigate);

  useEffect(() => {
    void getSettings().then((settings) => {
      setJwtHeaders(settings.jwtHeaders);
      setTokenPrefixes(settings.tokenPrefixes ?? DEFAULT_SETTINGS.tokenPrefixes);
      setSessionRetentionHours(settings.sessionRetentionHours);
      setMaxRequestsPerEndpoint(
        settings.maxRequestsPerEndpoint ?? DEFAULT_SETTINGS.maxRequestsPerEndpoint,
      );
      setMaxTotalRequests(settings.maxTotalRequests ?? DEFAULT_SETTINGS.maxTotalRequests);
      setCopyIncludeBodies(settings.copyIncludeBodies ?? DEFAULT_SETTINGS.copyIncludeBodies);

      // Initialize GC config from settings
      updateGCConfig({
        maxRequestsPerEndpoint:
          settings.maxRequestsPerEndpoint ?? DEFAULT_SETTINGS.maxRequestsPerEndpoint,
        maxTotalRequests: settings.maxTotalRequests ?? DEFAULT_SETTINGS.maxTotalRequests,
      });

      // Initial cleanup on load
      cleanupOldSessions(settings.sessionRetentionHours);
      // Also run GC to enforce limits on existing data
      garbageCollectRequests();
    });
  }, [cleanupOldSessions]);

  // Periodic cleanup every 5 minutes
  useEffect(() => {
    const interval = setInterval(
      () => {
        cleanupOldSessions(sessionRetentionHours);
      },
      5 * 60 * 1000,
    );
    return () => clearInterval(interval);
  }, [sessionRetentionHours, cleanupOldSessions]);

  const handleSaveSettings = async (settings: {
    jwtHeaders: string[];
    tokenPrefixes: string[];
    sessionRetentionHours: number;
    maxRequestsPerEndpoint: number;
    maxTotalRequests: number;
  }) => {
    await updateSettings(settings);
    setJwtHeaders(settings.jwtHeaders);
    setTokenPrefixes(settings.tokenPrefixes);
    setSessionRetentionHours(settings.sessionRetentionHours);
    setMaxRequestsPerEndpoint(settings.maxRequestsPerEndpoint);
    setMaxTotalRequests(settings.maxTotalRequests);

    // Update GC config and run GC immediately with new limits
    updateGCConfig({
      maxRequestsPerEndpoint: settings.maxRequestsPerEndpoint,
      maxTotalRequests: settings.maxTotalRequests,
    });
    garbageCollectRequests();

    setMainTab("requests");
  };

  const handleCopyIncludeBodiesChange = (value: boolean) => {
    setCopyIncludeBodies(value);
    void updateSettings({ copyIncludeBodies: value });
  };

  return (
    <div className="h-screen flex flex-col bg-background text-foreground">
      <header className="flex items-center justify-between px-3 py-2 border-b border-border">
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-semibold">Requests Visualizer</h1>
          {isDevMode() && (
            <span className="px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-yellow-500/20 text-yellow-600 dark:text-yellow-400 border border-yellow-500/30">
              dev
            </span>
          )}
          <span className="text-xs text-muted-foreground">{requests.length} requests</span>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setViewMode(viewMode === "grouped" ? "flat" : "grouped")}
            title={viewMode === "grouped" ? "Switch to flat view" : "Switch to grouped view"}
          >
            {viewMode === "grouped" ? <List className="w-4 h-4" /> : <Layers className="w-4 h-4" />}
          </Button>
          <Button variant="ghost" size="sm" onClick={clearRequests} title="Clear all requests">
            <Trash2 className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={cycleTheme} title={themeTitle}>
            <ThemeIcon mode={themeMode} className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setMainTab(mainTab === "settings" ? "requests" : "settings")}
            title="Settings"
          >
            <SettingsIcon className="w-4 h-4" />
          </Button>
        </div>
      </header>

      <Tabs
        value={mainTab}
        onValueChange={setMainTab}
        className="flex-1 flex flex-col overflow-hidden"
      >
        <TabsList className="mx-3 mt-2 w-fit">
          <TabsTrigger value="requests">Requests</TabsTrigger>
          <TabsTrigger value="sessions">
            <Globe className="w-4 h-4 mr-1" />
            Sessions
          </TabsTrigger>
          <TabsTrigger value="url-inspector">
            <Link2 className="w-4 h-4 mr-1" />
            URL
          </TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="requests" className="flex-1 overflow-hidden mt-0">
          <ResizablePanelGroup orientation="horizontal" className="h-full">
            <ResizablePanel defaultSize={40} minSize={25}>
              <RequestList
                groups={filteredGroupedRequests}
                requests={requests}
                filteredRequests={filteredRequests}
                selectedRequest={selectedRequest}
                onSelectRequest={setSelectedRequest}
                jwtHeaders={jwtHeaders}
                viewMode={viewMode}
                filters={filters}
                setFilters={setFilters}
                routeSegments={routeSegments}
                selectedIds={selectedIds}
                toggleSelected={toggleSelected}
                clearSelection={clearSelection}
                markedIds={markedIds}
                toggleMarked={toggleMarked}
                getRequestsForCopy={getRequestsForCopy}
                copyIncludeBodies={copyIncludeBodies}
                onCopyIncludeBodiesChange={handleCopyIncludeBodiesChange}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={60} minSize={30}>
              {selectedRequest ? (
                <div className="h-full flex flex-col">
                  <div className="flex items-center justify-end px-2 py-1 border-b border-border shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => setSelectedRequest(null)}
                      title="Close detail panel"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <RequestDetail request={selectedRequest} jwtHeaders={jwtHeaders} />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Select a request to view details
                </div>
              )}
            </ResizablePanel>
          </ResizablePanelGroup>
        </TabsContent>

        <TabsContent value="sessions" className="flex-1 overflow-hidden mt-0">
          <ResizablePanelGroup orientation="horizontal" className="h-full">
            <ResizablePanel defaultSize={40} minSize={25}>
              <SessionsView
                domainGroups={domainGroups}
                onSelectRequest={setSelectedRequest}
                selectedRequest={selectedRequest}
                onClearDomain={clearDomain}
                onClearPage={clearPage}
                jwtHeaders={jwtHeaders}
                tokenPrefixes={tokenPrefixes}
              />
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={60} minSize={30}>
              {selectedRequest ? (
                <div className="h-full flex flex-col">
                  <div className="flex items-center justify-end px-2 py-1 border-b border-border shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 w-6 p-0"
                      onClick={() => setSelectedRequest(null)}
                      title="Close detail panel"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                  <div className="flex-1 overflow-hidden">
                    <RequestDetail request={selectedRequest} jwtHeaders={jwtHeaders} />
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-center h-full text-muted-foreground">
                  Select a request to view details
                </div>
              )}
            </ResizablePanel>
          </ResizablePanelGroup>
        </TabsContent>

        <TabsContent value="url-inspector" className="flex-1 overflow-hidden mt-0">
          <URLInspector currentPageUrl={currentPageUrl} />
        </TabsContent>

        <TabsContent value="settings" className="flex-1 overflow-hidden mt-0">
          <Settings
            jwtHeaders={jwtHeaders}
            tokenPrefixes={tokenPrefixes}
            sessionRetentionHours={sessionRetentionHours}
            maxRequestsPerEndpoint={maxRequestsPerEndpoint}
            maxTotalRequests={maxTotalRequests}
            onSave={handleSaveSettings}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
