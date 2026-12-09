#import <AppKit/AppKit.h>
#import <QuickLookThumbnailing/QuickLookThumbnailing.h>
#import <ImageIO/ImageIO.h>
#include "native_plugin.h"
#include <dlfcn.h>
#include <sys/stat.h>
#include <mutex>
#include <condition_variable>
#include <deque>
#include <thread>
#include <iostream>
#include <utility>
#ifdef TEMPLATE_CATALOG_TEST
#include <functional>
#endif

using namespace NSNativePlugin;

static BOOL Excluded(NSString *name, NSArray *exclude) {
    if ([name hasPrefix:@"."] || [name hasPrefix:@"~$"]) return YES;
    for (NSString *part in exclude) if ([name caseInsensitiveCompare:part] == NSOrderedSame) return YES;
    return NO;
}
static BOOL InvalidPath(NSString *path) {
    return [path rangeOfCharacterFromSet:[NSCharacterSet characterSetWithRange:NSMakeRange(0, 1)]].location != NSNotFound ||
        [path.pathComponents containsObject:@".."] || [path.pathComponents containsObject:@"."];
}
static BOOL Inside(NSString *path, NSString *root) {
    return [path hasPrefix:[root stringByAppendingString:@"/"]];
}
static NSString *RealPath(NSString *path) {
    char resolved[PATH_MAX];
    return realpath(path.fileSystemRepresentation, resolved) ? [NSString stringWithUTF8String:resolved] : nil;
}
// Catalog, preview and edit paths obey the same exclusions, including every ancestor.
static BOOL Allowed(NSString *root, NSString *relative, NSArray *exclude) {
    NSString *path = root;
    for (NSString *part in relative.pathComponents) {
        if (Excluded(part, exclude)) return NO;
        path = [path stringByAppendingPathComponent:part];
        struct stat meta;
        if (lstat(path.fileSystemRepresentation, &meta) == 0 && S_ISLNK(meta.st_mode)) return NO;
        NSNumber *hidden;
        [[NSURL fileURLWithPath:path] getResourceValue:&hidden forKey:NSURLIsHiddenKey error:nil];
        if (hidden.boolValue) return NO;
    }
    return YES;
}
static NSDictionary *ReadCatalog(NSString *root, NSString *directory, NSArray *exclude) {
    if (directory.isAbsolutePath || InvalidPath(directory)) return @{@"error": @"FORBIDDEN"};
    directory = [directory.pathComponents componentsJoinedByString:@"/"];
    if (!Allowed(root, directory, exclude)) return @{@"error": @"FORBIDDEN"};
    NSString *path = RealPath([root stringByAppendingPathComponent:directory]);
    if (!path) return @{@"error": @"READ_FAILED"};
    if (![path isEqualToString:root] && !Inside(path, root)) return @{@"error": @"FORBIDDEN"};
    NSArray *keys = @[NSURLIsDirectoryKey, NSURLIsRegularFileKey, NSURLIsSymbolicLinkKey];
    NSArray *entries = [NSFileManager.defaultManager contentsOfDirectoryAtURL:[NSURL fileURLWithPath:path]
        includingPropertiesForKeys:keys options:NSDirectoryEnumerationSkipsHiddenFiles error:nil];
    if (!entries) return @{@"error": @"READ_FAILED"};
    NSMutableArray *folders = [NSMutableArray array], *templates = [NSMutableArray array];
    for (NSURL *url in entries) {
        NSString *name = url.lastPathComponent;
        NSDictionary *values = [url resourceValuesForKeys:keys error:nil];
        if (!values) return @{@"error": @"READ_FAILED"};
        if (Excluded(name, exclude) || [values[NSURLIsSymbolicLinkKey] boolValue]) continue;
        if ([values[NSURLIsDirectoryKey] boolValue]) {
            [folders addObject:@{@"name": name, @"directory": directory.length ? [directory stringByAppendingPathComponent:name] : name}];
        } else if ([values[NSURLIsRegularFileKey] boolValue] && [name.pathExtension.lowercaseString isEqualToString:@"dotx"]) {
            [templates addObject:@{@"name": name.stringByDeletingPathExtension, @"path": url.path}];
        }
    }
    NSComparator compare = ^NSComparisonResult(NSDictionary *a, NSDictionary *b) { return [a[@"name"] localizedStandardCompare:b[@"name"]]; };
    [folders sortUsingComparator:compare];
    [templates sortUsingComparator:compare];
    return @{@"name": root.lastPathComponent, @"directory": directory, @"folders": folders, @"templates": templates};
}
static NSString *TemplatePath(NSString *root, NSString *path, NSArray *exclude) {
    if (!root || ![path isKindOfClass:NSString.class] || !path.isAbsolutePath || InvalidPath(path) || !Inside(path, root) ||
        ![path.pathExtension.lowercaseString isEqualToString:@"dotx"] || !Allowed(root, [path substringFromIndex:root.length + 1], exclude)) return nil;
    path = RealPath(path);
    struct stat meta;
    return path && Inside(path, root) && !stat(path.fileSystemRepresentation, &meta) && S_ISREG(meta.st_mode) ? path : nil;
}
static NSDictionary *ReadPreview(NSString *root, NSString *path, dispatch_group_t pending, NSArray *exclude) {
    path = TemplatePath(root, path, exclude);
    if (!path) return @{@"error": @"FORBIDDEN"};
    QLThumbnailGenerationRequest *request = [[QLThumbnailGenerationRequest alloc] initWithFileAtURL:[NSURL fileURLWithPath:path]
        size:CGSizeMake(240, 340) scale:2 representationTypes:QLThumbnailGenerationRequestRepresentationTypeThumbnail];
    dispatch_semaphore_t ready = dispatch_semaphore_create(0);
    __block QLThumbnailRepresentation *result;
    dispatch_group_enter(pending);
    [QLThumbnailGenerator.sharedGenerator generateBestRepresentationForRequest:request completionHandler:^(QLThumbnailRepresentation *thumbnail, NSError *) {
        result = thumbnail;
        dispatch_semaphore_signal(ready);
        dispatch_group_leave(pending);
    }];
    if (dispatch_semaphore_wait(ready, dispatch_time(DISPATCH_TIME_NOW, 10 * NSEC_PER_SEC))) {
        [QLThumbnailGenerator.sharedGenerator cancelRequest:request];
        return @{@"error": @"PREVIEW_FAILED"};
    }
    if (!result || result.type != QLThumbnailRepresentationTypeThumbnail || !result.CGImage) return @{@"error": @"PREVIEW_FAILED"};
    NSMutableData *jpeg = [NSMutableData data];
    CGImageDestinationRef destination = CGImageDestinationCreateWithData((__bridge CFMutableDataRef)jpeg, CFSTR("public.jpeg"), 1, nil);
    if (!destination) return @{@"error": @"PREVIEW_FAILED"};
    CGImageDestinationAddImage(destination, result.CGImage, (__bridge CFDictionaryRef)@{(__bridge NSString *)kCGImageDestinationLossyCompressionQuality: @0.8});
    BOOL ok = CGImageDestinationFinalize(destination);
    CFRelease(destination);
    return ok ? @{@"url": [@"data:image/jpeg;base64," stringByAppendingString:[jpeg base64EncodedStringWithOptions:0]]} : @{@"error": @"PREVIEW_FAILED"};
}
static NSDictionary *ReadObject(NSString *path) {
    NSData *data = path ? [NSData dataWithContentsOfFile:path] : nil;
    id value = data ? [NSJSONSerialization JSONObjectWithData:data options:NSJSONReadingFragmentsAllowed error:nil] : nil;
    return [value isKindOfClass:NSDictionary.class] ? value : nil;
}
static NSString *DirectoryPath(id path) {
    if (![path isKindOfClass:NSString.class] || ![path isAbsolutePath] || InvalidPath(path)) return nil;
    path = RealPath(path);
    struct stat meta;
    return path && !stat([path fileSystemRepresentation], &meta) && S_ISDIR(meta.st_mode) ? path : nil;
}
static NSString *Root(NSDictionary *config, NSString *settings) {
    NSString *root = DirectoryPath(ReadObject(settings)[@"root"]);
    if (root) return root;
    root = config[@"root"];
    return [root isKindOfClass:NSString.class] ? DirectoryPath(root.stringByExpandingTildeInPath) : nil;
}
static NSString *SettingsPath(NSString *library) {
    NSString *path = library.stringByDeletingLastPathComponent;
    while (path.length > 1 && ![path.pathExtension.lowercaseString isEqualToString:@"app"]) path = path.stringByDeletingLastPathComponent;
    NSString *identifier = [NSBundle bundleWithPath:path].bundleIdentifier;
    if (!identifier.length || [identifier containsString:@"/"] || InvalidPath(identifier)) return nil;
    return [[NSHomeDirectory() stringByAppendingPathComponent:@"Library/Application Support"]
        stringByAppendingPathComponent:[identifier stringByAppendingPathComponent:@"advanced-templates.json"]];
}
static NSArray *Exclusions(NSDictionary *config) {
    NSArray *exclude = config[@"exclude"];
    if (![exclude isKindOfClass:NSArray.class]) exclude = nil;
    for (id name in exclude) {
        if (![name isKindOfClass:NSString.class] || ![name length] || [name containsString:@"/"] ||
            [name rangeOfCharacterFromSet:[NSCharacterSet characterSetWithRange:NSMakeRange(0, 1)]].location != NSNotFound) {
            exclude = nil;
            break;
        }
    }
    return exclude;
}
static NSArray *Arguments(NSDictionary *config, const std::string &arguments, NSUInteger count, bool labels = false) {
    NSData *data = [NSData dataWithBytes:arguments.data() length:arguments.size()];
    id args = [NSJSONSerialization JSONObjectWithData:data options:NSJSONReadingFragmentsAllowed error:nil];
    if (![config[@"token"] isKindOfClass:NSString.class] || ![args isKindOfClass:NSArray.class] ||
        [args count] != count || ![args[0] isEqual:config[@"token"]] || (count == 2 && ![args[1] isKindOfClass:(labels ? NSDictionary.class : NSString.class)])) return nil;
    return args;
}
static NSDictionary *ReadRequest(NSString *configPath, NSString *settings, const std::string &arguments, const std::string &method, dispatch_group_t pending) {
    NSDictionary *config = ReadObject(configPath);
    NSArray *args = Arguments(config, arguments, 2);
    if (!args) return @{@"error": @"FORBIDDEN"};
    NSString *root = Root(config, settings);
    if (!root) return @{@"error": @"READ_FAILED"};
    NSArray *exclude = Exclusions(config);
    if (method == "edit") {
        NSString *path = TemplatePath(root, args[1], exclude);
        return path ? @{@"path": path} : @{@"error": @"FORBIDDEN"};
    }
    return method == "preview" ? ReadPreview(root, args[1], pending, exclude) : ReadCatalog(root, args[1], exclude);
}
static std::string JSON(id value) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:value options:0 error:nil];
    return std::string((const char *)data.bytes, data.length);
}
static BOOL SaveRoot(NSString *settings, NSString *root) {
    if (!settings || !DirectoryPath(root)) return NO;
    if (![NSFileManager.defaultManager createDirectoryAtPath:settings.stringByDeletingLastPathComponent
        withIntermediateDirectories:YES attributes:@{NSFilePosixPermissions: @0700} error:nil]) return NO;
    NSData *data = [NSJSONSerialization dataWithJSONObject:@{@"root": root} options:0 error:nil];
    return [data writeToFile:settings options:NSDataWritingAtomic error:nil];
}
static void OnMain(dispatch_block_t action) {
    if (NSThread.isMainThread) action();
    else dispatch_sync(dispatch_get_main_queue(), action);
}

class AdvancedTemplates : public CNativePluginBase {
#ifdef TEMPLATE_CATALOG_TEST
    friend int main(int, char **);
#endif
    struct Call { std::string args, method; IJsCallResolver *resolver; };
    std::mutex mutex, stopMutex;
    std::condition_variable ready;
    std::deque<Call> calls;
    bool stopped = false;
    dispatch_group_t pending = dispatch_group_create();
    NSString *config = nil, *settings = nil;
    IPluginHostRenderer *renderer = nullptr;
    IPluginHostBrowser *browser = nullptr;
    IJsCallResolver *choosing = nullptr;
    std::thread worker;
    void Run() {
        for (;;) {
            std::unique_lock<std::mutex> lock(mutex);
            ready.wait(lock, [this] { return stopped || !calls.empty(); });
            if (calls.empty()) return;
            Call call = std::move(calls.front());
            calls.pop_front();
            lock.unlock();
            @autoreleasepool {
                try {
                    call.resolver->Resolve(JSON(ReadRequest(config, settings, call.args, call.method, pending)));
                } catch (...) { call.resolver->Reject("READ_FAILED"); }
                call.resolver->Release();
            }
        }
    }
public:
    ~AdvancedTemplates() override { Stop(); }
    int ApiVersion() override { return NATIVE_PLUGIN_API_VERSION; }
    const char *Version() override { return "1.2"; }
    void Start(IPluginHost *host) override {
        if (!config) {
            Dl_info library;
            if (!dladdr((const void *)&CreateNativePlugin, &library)) return;
            NSString *path = [NSString stringWithUTF8String:library.dli_fname];
            config = [path.stringByDeletingLastPathComponent stringByAppendingPathComponent:@"templates.json"];
            settings = SettingsPath(path);
        }
        if (host->Role() == EPluginRole::Browser) browser = static_cast<IPluginHostBrowser *>(host);
        else if (host->Role() == EPluginRole::Renderer) {
            renderer = static_cast<IPluginHostRenderer *>(host);
            renderer->RegisterJsMethod("advancedTemplateCatalog", true);
            renderer->RegisterJsMethod("advancedTemplatePreview", true);
            renderer->RegisterJsMethod("advancedTemplateEdit", true);
            renderer->RegisterJsMethod("advancedTemplateChooseFolder", true);
            worker = std::thread([this] { Run(); });
        }
    }
    void Stop() override {
        std::lock_guard<std::mutex> stopLock(stopMutex);
        IJsCallResolver *chooser;
        {
            std::lock_guard<std::mutex> lock(mutex);
            stopped = true;
            chooser = std::exchange(choosing, nullptr);
        }
        if (chooser) {
            chooser->Reject("READER_STOPPED");
            chooser->Release();
        }
        ready.notify_one();
        if (worker.joinable()) worker.join();
        // QL promises completion even after cancellation. Drain timed-out callbacks before unload.
        dispatch_group_wait(pending, DISPATCH_TIME_FOREVER);
    }
    bool OnJsMethodAsync(const std::string &name, const std::string &args, IJsCallResolver *resolver) override {
        if (name != "advancedTemplateCatalog" && name != "advancedTemplatePreview" && name != "advancedTemplateEdit" && name != "advancedTemplateChooseFolder") return false;
        {
            std::unique_lock<std::mutex> lock(mutex);
            if (!stopped && renderer) {
                if (name == "advancedTemplateChooseFolder") {
                    NSDictionary *current = ReadObject(config);
                    NSArray *values = Arguments(current, args, 2, true);
                    const char *error = nullptr;
                    if (!values) error = "FORBIDDEN";
                    else if (choosing) error = "CHOOSER_PENDING";
                    else {
                        choosing = resolver;
                        lock.unlock();
                        NSDictionary *labels = values[1];
                        renderer->SendToBrowser("advancedTemplates.choose", JSON(labels));
                        return true;
                    }
                    lock.unlock();
                    resolver->Reject(error);
                    resolver->Release();
                    return true;
                }
                if (name == "advancedTemplateEdit") {
                    // SendToBrowser needs the V8 context of this call; the browser re-validates the path.
                    NSArray *values = Arguments(ReadObject(config), args, 2);
                    lock.unlock();
                    if (!values) resolver->Reject("FORBIDDEN");
                    else {
                        renderer->SendToBrowser("advancedTemplates.open", JSON(@{@"path": values[1]}));
                        resolver->Resolve("{\"ok\":true}");
                    }
                    resolver->Release();
                    return true;
                }
                // A folder listing must not wait behind queued thumbnails.
                if (name == "advancedTemplatePreview") calls.push_back({args, "preview", resolver});
                else calls.push_front({args, "catalog", resolver});
                ready.notify_one();
                return true;
            }
        }
        resolver->Reject("READER_STOPPED");
        resolver->Release();
        return true;
    }
    bool OnMessage(const std::string &name, const std::string &args) override {
        if (renderer && name == "advancedTemplates.chosen") {
            IJsCallResolver *chooser;
            {
                std::lock_guard<std::mutex> lock(mutex);
                chooser = std::exchange(choosing, nullptr);
            }
            // CEF can run the JS continuation immediately and request the new catalog.
            if (chooser) {
                chooser->Resolve(args);
                chooser->Release();
            }
            return true;
        }
        if (!browser || (name != "advancedTemplates.open" && name != "advancedTemplates.choose")) return false;
        { std::lock_guard<std::mutex> lock(mutex); if (stopped) return true; }
        // Finish main-queue work before returning: no plugin callbacks survive unload.
        dispatch_block_t action = ^{
            @autoreleasepool {
                NSDictionary *current = ReadObject(config);
                if (name == "advancedTemplates.open") {
                    NSData *data = [NSData dataWithBytes:args.data() length:args.size()];
                    id value = [NSJSONSerialization JSONObjectWithData:data options:NSJSONReadingFragmentsAllowed error:nil];
                    NSString *path = [value isKindOfClass:NSDictionary.class] ? TemplatePath(Root(current, settings), value[@"path"], Exclusions(current)) : nil;
                    if (path && [NSApp.delegate respondsToSelector:@selector(application:openFiles:)])
                        [(id)NSApp.delegate application:NSApp openFiles:@[path]];
                } else {
                    NSOpenPanel *panel = NSOpenPanel.openPanel;
                    panel.canChooseDirectories = YES;
                    panel.canChooseFiles = NO;
                    panel.allowsMultipleSelection = NO;
                    panel.canCreateDirectories = NO;
                    NSData *data = [NSData dataWithBytes:args.data() length:args.size()];
                    id labels = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
                    if ([labels isKindOfClass:NSDictionary.class]) {
                        if ([labels[@"prompt"] isKindOfClass:NSString.class] && [labels[@"prompt"] length] <= 200) panel.prompt = labels[@"prompt"];
                        if ([labels[@"message"] isKindOfClass:NSString.class] && [labels[@"message"] length] <= 200) panel.message = labels[@"message"];
                    }
                    NSString *root = Root(current, settings);
                    if (root) panel.directoryURL = [NSURL fileURLWithPath:root];
                    NSDictionary *result = @{@"cancelled": @YES};
                    if ([panel runModal] == NSModalResponseOK) {
                        NSString *path = panel.URL.path;
                        result = SaveRoot(settings, path) ? @{@"root": path} : @{@"error": @"SAVE_ROOT_FAILED"};
                    }
                    browser->SendToRenderers("advancedTemplates.chosen", JSON(result));
                }
            }
        };
        OnMain(action);
        return true;
    }
};

extern "C" NATIVE_PLUGIN_EXPORT INativePlugin *CreateNativePlugin(int version) {
    return version == NATIVE_PLUGIN_API_VERSION ? new AdvancedTemplates() : nullptr;
}
extern "C" NATIVE_PLUGIN_EXPORT void DestroyNativePlugin(INativePlugin *plugin) { delete plugin; }
extern "C" NATIVE_PLUGIN_EXPORT int NativePluginRoles() { return NP_ROLE_BROWSER | NP_ROLE_RENDERER; }

#ifdef TEMPLATE_CATALOG_TEST
@interface TestApplication : NSObject
@property(strong) id delegate;
@end
@implementation TestApplication
@end
@interface TestDelegate : NSObject
@property(strong) NSMutableArray *opened;
@property BOOL main;
@end
@implementation TestDelegate
- (void)application:(NSApplication *)app openFiles:(NSArray *)paths {
    (void)app;
    [self.opened addObjectsFromArray:paths];
    self.main = NSThread.isMainThread;
}
@end
class TestBrowser : public IPluginHostBrowser {
public:
    EPluginRole Role() override { return EPluginRole::Browser; }
    std::string IsOpen(const std::wstring &) override { return ""; }
    void ExecuteEditorScript(const std::string &, const std::string &) override { std::abort(); }
    void SendToRenderers(const std::string &, const std::string &) override { std::abort(); }
};
class TestHost : public IPluginHostRenderer {
public:
    int methods = 0, messages = 0;
    std::string name, args;
    EPluginRole Role() override { return EPluginRole::Renderer; }
    void RegisterJsMethod(const std::string &, bool async) override { if (!async) std::abort(); methods++; }
    void ExecuteJS(const std::string &) override { std::abort(); }
    void SendToBrowser(const std::string &method, const std::string &value) override { name = method; args = value; messages++; }
    std::string GetParam(const std::string &) override { return ""; }
};
class TestResolver : public IJsCallResolver {
    dispatch_semaphore_t done = dispatch_semaphore_create(0);
public:
    int resolved = 0, rejected = 0, released = 0;
    std::string value;
    std::function<void()> onResolve;
    void Resolve(const std::string &json) override {
        if (json.empty() || resolved || rejected || released) std::abort();
        value = json;
        resolved++;
        if (onResolve) onResolve();
    }
    void Reject(const std::string &) override { if (resolved || rejected || released) std::abort(); rejected++; }
    void Release() override { if (resolved + rejected != 1 || released) std::abort(); released++; dispatch_semaphore_signal(done); }
    void Wait() { if (dispatch_semaphore_wait(done, dispatch_time(DISPATCH_TIME_NOW, 5 * NSEC_PER_SEC))) std::abort(); }
};
int main(int argc, char **argv) {
    if (argc != 5) return 1;
    @autoreleasepool {
        NSString *config = [NSString stringWithUTF8String:argv[1]], *settings = [NSString stringWithUTF8String:argv[4]];
        NSData *data = [[NSString stringWithUTF8String:argv[2]] dataUsingEncoding:NSUTF8StringEncoding];
        NSArray *args = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
        if (std::string(argv[3]) == "settings-path") {
            std::cout << JSON(@{@"path": SettingsPath(args[1]) ?: @""}) << std::endl;
        } else if (std::string(argv[3]) == "save") {
            std::cout << JSON(@{@"ok": @(SaveRoot(settings, args[1]))}) << std::endl;
        } else if (std::string(argv[3]) == "browser-edit") {
            TestBrowser host;
            AdvancedTemplates plugin;
            plugin.config = config; plugin.settings = settings;
            plugin.Start(&host);
            if (plugin.worker.joinable()) std::abort();
            TestDelegate *delegate = [TestDelegate new];
            delegate.opened = [NSMutableArray new];
            TestApplication *app = [TestApplication new];
            app.delegate = delegate;
            NSApp = (NSApplication *)app;
            plugin.OnMessage("advancedTemplates.open", JSON(@{@"path": args[1]}));
            NSApp = nil;
            plugin.Stop();
            std::cout << JSON(@{@"opened": delegate.opened, @"main": @(delegate.main)}) << std::endl;
        } else if (std::string(argv[3]) == "lifecycle") {
            TestHost host;
            AdvancedTemplates plugin;
            plugin.config = config; plugin.settings = settings;
            plugin.Start(&host);
            TestResolver edit, invalid, token, missingLabels, first, second, catalog, cancel, stopped;
            plugin.OnJsMethodAsync("advancedTemplateEdit", argv[2], &edit); edit.Wait();
            bool edited = edit.value == "{\"ok\":true}" && host.name == "advancedTemplates.open" && host.args == JSON(@{@"path": args[1]});
            plugin.OnJsMethodAsync("advancedTemplateEdit", JSON(@[@"wrong", args[1]]), &invalid); invalid.Wait();
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", JSON(@[@"wrong", @{}]), &token); token.Wait();
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", JSON(@[args[0]]), &missingLabels); missingLabels.Wait();
            std::string choose = JSON(@[args[0], @{}]), chosen = "{\"root\":\"/chosen\"}", cancelled = "{\"cancelled\":true}";
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", choose, &first);
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", choose, &second); second.Wait();
            if (host.messages != 2 || host.name != "advancedTemplates.choose" || host.args != "{}") std::abort();
            first.onResolve = [&] {
                // CEF can run the awaiting JS continuation before Resolve returns.
                plugin.OnJsMethodAsync("advancedTemplateCatalog", JSON(@[args[0], @""]), &catalog);
            };
            plugin.OnMessage("advancedTemplates.chosen", chosen); first.Wait();
            catalog.Wait();
            if (!catalog.resolved || catalog.value.find("\"directory\":\"\"") == std::string::npos) std::abort();
            plugin.OnMessage("advancedTemplates.chosen", chosen);
            NSDictionary *labels = @{@"prompt": @"prompt", @"message": @"message"};
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", JSON(@[args[0], labels]), &cancel);
            if (host.name != "advancedTemplates.choose" || host.args != JSON(labels)) std::abort();
            plugin.OnMessage("advancedTemplates.chosen", cancelled); cancel.Wait();
            plugin.OnJsMethodAsync("advancedTemplateChooseFolder", choose, &stopped);
            plugin.Stop(); stopped.Wait(); plugin.Stop();
            std::cout << JSON(@{@"roles": @(NativePluginRoles()), @"methods": @(host.methods), @"edit": @(edited),
                @"invalid": @(invalid.rejected == 1), @"token": @(token.rejected == 1 && missingLabels.rejected == 1), @"duplicate": @(second.rejected == 1),
                @"chosen": @(first.value == chosen && first.released == 1), @"cancelled": @(cancel.value == cancelled),
                @"stopped": @(stopped.rejected == 1 && stopped.released == 1)}) << std::endl;
        } else if (std::string(argv[3]) == "exceptions") {
            int caught = 0;
            try { @throw [NSException exceptionWithName:@"TemplateTest" reason:nil userInfo:nil]; }
            catch (...) { caught++; }
            try { throw std::runtime_error("TemplateTest"); }
            catch (...) { caught++; }
            std::cout << "{\"caught\":" << caught << "}" << std::endl;
        } else if (std::string(argv[3]) == "queue") {
            AdvancedTemplates plugin;
            plugin.config = [NSString stringWithUTF8String:argv[1]];
            plugin.settings = [NSString stringWithUTF8String:argv[4]];
            TestHost host;
            plugin.Start(&host);
            TestResolver resolvers[9];
            std::thread senders[8];
            for (int i = 0; i < 8; i++) senders[i] = std::thread([&, i] {
                plugin.OnJsMethodAsync(i % 2 ? "advancedTemplatePreview" : "advancedTemplateCatalog", argv[2], &resolvers[i]);
            });
            for (auto &sender : senders) sender.join();
            plugin.Stop();
            plugin.OnJsMethodAsync("advancedTemplateCatalog", argv[2], &resolvers[8]);
            int resolved = 0, rejected = 0, released = 0;
            for (auto &resolver : resolvers) { resolved += resolver.resolved; rejected += resolver.rejected; released += resolver.released; }
            std::cout << "{\"resolved\":" << resolved << ",\"rejected\":" << rejected << ",\"released\":" << released << "}" << std::endl;
        } else {
            dispatch_group_t pending = dispatch_group_create();
            std::cout << JSON(ReadRequest([NSString stringWithUTF8String:argv[1]], [NSString stringWithUTF8String:argv[4]], argv[2], argv[3], pending)) << std::endl;
            dispatch_group_wait(pending, DISPATCH_TIME_FOREVER);
        }
    }
}
#endif
