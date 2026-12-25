using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Text;
using System.Windows.Automation;
using System.Runtime.InteropServices;

// Direct, local requests only. Do not inspect passwords or edit-field values.
static class WindowControls {
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr handle);

    static string Key(string value) {
        string key=value.Trim().ToLowerInvariant().Replace(" ","").Replace(".","");
        switch(key){
            case "paint":return "mspaint";
            case "vscode":case "visualstudiocode":return "code";
            case "calculator":return "calculatorapp";
            case "googlechrome":return "chrome";
            case "edge":case "microsoftedge":return "msedge";
            case "word":return "winword";
            case "fileexplorer":return "explorer";
            default:return key;
        }
    }
    static int Report(string message){Console.Write(message);return 0;}
    public static int Run(bool press){
        Console.InputEncoding=new UTF8Encoding(false);
        string app=Key(Console.ReadLine());
        string label=press?Console.ReadLine().Trim():"";
        if(app.Length==0||app=="pixel"||app=="electron"||app=="windowsinput")return Report("Choose another app.");
        AutomationElement target=null;
        foreach(AutomationElement window in AutomationElement.RootElement.FindAll(TreeScope.Children,
                new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Window))){
            try{
                IntPtr handle=new IntPtr(window.Current.NativeWindowHandle);
                if(handle==IntPtr.Zero||IsIconic(handle)||!IsWindowVisible(handle))continue;
                using(var proc=Process.GetProcessById(window.Current.ProcessId)){
                    if(Key(proc.ProcessName)!=app)continue;
                }
                if(target!=null)return Report("More than one window matches. Keep just one visible.");
                target=window;
            }catch(ElementNotAvailableException){}catch(ArgumentException){}catch(System.ComponentModel.Win32Exception){}
        }
        if(target==null)return Report("No visible window matched. Restore the app and use its Windows process name.");
        var condition=new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty,ControlType.Button),
            new PropertyCondition(AutomationElement.IsEnabledProperty,true),
            new PropertyCondition(AutomationElement.IsOffscreenProperty,false),
            new PropertyCondition(AutomationElement.IsInvokePatternAvailableProperty,true));
        AutomationElement button=null;
        var options=new List<string>();
        foreach(AutomationElement item in target.FindAll(TreeScope.Descendants,condition)){
            if(item.Current.IsPassword)continue;
            string name=item.Current.Name.Trim();
            if(name.Length==0||name.Length>80||name.Contains("\n"))continue;
            if(options.Count<30&&!options.Contains(name))options.Add(name);
            if(!press||!String.Equals(name,label,StringComparison.OrdinalIgnoreCase))continue;
            if(button!=null)return Report("More than one button matches. No click sent.");
            button=item;
        }
        if(options.Count==0)return Report("No accessible buttons in this window.");
        if(!press)return Report("Buttons: "+String.Join(" · ",options));
        if(button==null)return Report("No matching button. Try listing the buttons first.");
        object pattern;
        if(button.Current.IsOffscreen||!button.Current.IsEnabled||
           !String.Equals(button.Current.Name.Trim(),label,StringComparison.OrdinalIgnoreCase)||
           !button.TryGetCurrentPattern(InvokePattern.Pattern,out pattern))return Report("The button changed. No click sent.");
        ((InvokePattern)pattern).Invoke();
        return Report("Pressed "+label+".");
    }
}
