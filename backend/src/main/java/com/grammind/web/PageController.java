package com.grammind.web;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * When the website pages are served by this backend (the deployed site), a page address such as /plan or
 * /start/business is answered with the Angular app, which then shows the right page. Files (anything with a dot)
 * and /api addresses are not affected.
 */
@Controller
public class PageController {
    @GetMapping({"/{a:(?!api$)[^.]*}", "/{a:(?!api$)[^.]*}/{b:[^.]*}"})
    public String page() {
        return "forward:/index.html";
    }
}
